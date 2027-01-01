use crate::adb::client::run_adb;
use crate::adb::devices::{detect_transport, parse_devices_output};
use crate::adb::wifi_qr::list_mdns_services;
use crate::models::{TroubleshootCheck, TroubleshootReport};

use super::server_log::{extract_recent_errors, probe_tcp_target, read_adb_log_tail};

/// Runs a suite of diagnostics for either `"wireless"` or `"cable"` connections.
pub async fn diagnose_connection(
    adb_bin: &str,
    mode: &str,
    target: Option<&str>,
) -> Result<TroubleshootReport, String> {
    let normalized_mode = if mode.eq_ignore_ascii_case("cable") || mode.eq_ignore_ascii_case("usb")
    {
        "cable"
    } else {
        "wireless"
    };

    let clean_target = target
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let mut checks: Vec<TroubleshootCheck> = Vec::new();

    // 1. ADB binary & version
    let adb_version = match run_adb(adb_bin, &["version"]).await {
        Ok(res) if res.success => {
            let first_line = res.stdout.lines().next().unwrap_or("adb available").trim();
            let second_line = res.stdout.lines().nth(1).unwrap_or("").trim();
            let ver = if second_line.is_empty() {
                first_line.to_string()
            } else {
                format!("{first_line} ({second_line})")
            };
            checks.push(TroubleshootCheck {
                id: "adb_binary".to_string(),
                title: "ADB binary".to_string(),
                status: "ok".to_string(),
                detail: ver.clone(),
                hint: Some(format!("Path: {adb_bin}")),
                action: None,
            });
            Some(ver)
        }
        Ok(res) => {
            checks.push(TroubleshootCheck {
                id: "adb_binary".to_string(),
                title: "ADB binary".to_string(),
                status: "error".to_string(),
                detail: res.message,
                hint: Some("Check Setup page to verify Android Platform Tools.".to_string()),
                action: None,
            });
            None
        }
        Err(e) => {
            checks.push(TroubleshootCheck {
                id: "adb_binary".to_string(),
                title: "ADB binary".to_string(),
                status: "error".to_string(),
                detail: e,
                hint: Some("Install Android Platform Tools and re-run check.".to_string()),
                action: None,
            });
            None
        }
    };

    // 2. ADB server log inspection
    let (log_path, log_tail) = read_adb_log_tail(60);
    let recent_errors = extract_recent_errors(&log_tail);
    let has_no_route = recent_errors
        .iter()
        .any(|l| l.to_ascii_lowercase().contains("no route to host"));
    let has_cert_error = recent_errors
        .iter()
        .any(|l| l.to_ascii_lowercase().contains("certificate_unknown"));

    // 3. Devices status
    let raw_devices = match run_adb(adb_bin, &["devices", "-l"]).await {
        Ok(res) if res.success => parse_devices_output(&res.stdout),
        _ => Vec::new(),
    };

    // 4. mDNS services & TCP probe (for wireless)
    let mut mdns_services = Vec::new();
    let mut tcp_reachable: Option<bool> = None;

    if normalized_mode == "wireless" {
        if let Some(ref addr) = clean_target {
            match probe_tcp_target(addr).await {
                Ok(()) => {
                    tcp_reachable = Some(true);
                    if has_no_route {
                        checks.push(TroubleshootCheck {
                            id: "tcp_vs_adb_mismatch".to_string(),
                            title: "Direct TCP works, ADB server blocked".to_string(),
                            status: "error".to_string(),
                            detail: format!(
                                "Reached {addr} directly, but ADB server logged 'No route to host'."
                            ),
                            hint: Some(
                                "This usually happens when a stale ADB server was spawned without macOS Local Network permission. Click 'Restart ADB Server' below to fix it."
                                    .to_string(),
                            ),
                            action: Some("restart_adb".to_string()),
                        });
                    } else {
                        checks.push(TroubleshootCheck {
                            id: "tcp_probe".to_string(),
                            title: "Target TCP reachability".to_string(),
                            status: "ok".to_string(),
                            detail: format!("Successfully reached {addr} over TCP."),
                            hint: Some(
                                "If pairing still fails with 'protocol fault', restart the ADB server."
                                    .to_string(),
                            ),
                            action: Some("restart_adb".to_string()),
                        });
                    }
                }
                Err(err) => {
                    tcp_reachable = Some(false);
                    checks.push(TroubleshootCheck {
                        id: "tcp_probe".to_string(),
                        title: "Target TCP reachability".to_string(),
                        status: "error".to_string(),
                        detail: format!("Could not reach {addr}: {err}"),
                        hint: Some(
                            "Verify both devices are on the same Wi-Fi (no guest/AP isolation), check the port shown on the phone (pairing port differs from connect port), and ensure the pairing dialog is still open."
                                .to_string(),
                        ),
                        action: Some("restart_adb".to_string()),
                    });
                }
            }
        }

        if has_no_route && tcp_reachable != Some(true) {
            checks.push(TroubleshootCheck {
                id: "server_no_route".to_string(),
                title: "ADB server logged 'No route to host'".to_string(),
                status: "error".to_string(),
                detail: "Recent ADB server log shows 'No route to host' when contacting a LAN device.".to_string(),
                hint: Some(
                    "Restart the ADB server. On macOS, also check System Settings → Privacy & Security → Local Network."
                        .to_string(),
                ),
                action: Some("restart_adb".to_string()),
            });
        } else if has_cert_error {
            checks.push(TroubleshootCheck {
                id: "server_tls_cert".to_string(),
                title: "Stale wireless TLS certificate detected".to_string(),
                status: "warn".to_string(),
                detail: "ADB server logged SSLV3_ALERT_CERTIFICATE_UNKNOWN for a wireless device.".to_string(),
                hint: Some(
                    "The phone forgot this computer's pairing key. Pair again using Wireless QR or the 6-digit pairing code."
                        .to_string(),
                ),
                action: Some("open_qr".to_string()),
            });
        } else if recent_errors.is_empty() {
            checks.push(TroubleshootCheck {
                id: "server_log".to_string(),
                title: "ADB server log".to_string(),
                status: "ok".to_string(),
                detail: if log_path.is_some() {
                    "No recent connection errors found in ADB server log.".to_string()
                } else {
                    "ADB server log file not found (no errors recorded).".to_string()
                },
                hint: None,
                action: None,
            });
        }

        match list_mdns_services(adb_bin).await {
            Ok(services) => {
                let count = services.len();
                mdns_services = services;
                checks.push(TroubleshootCheck {
                    id: "mdns_discovery".to_string(),
                    title: "mDNS wireless discovery".to_string(),
                    status: if count > 0 { "ok" } else { "warn" }.to_string(),
                    detail: if count > 0 {
                        format!("Discovered {count} wireless debugging service(s).")
                    } else {
                        "No _adb-tls services discovered on the local network.".to_string()
                    },
                    hint: if count == 0 {
                        Some(
                            "Enable Wireless debugging on the phone and ensure both devices share the same Wi-Fi network. Restarting ADB server can also refresh mDNS."
                                .to_string(),
                        )
                    } else {
                        None
                    },
                    action: if count == 0 {
                        Some("restart_adb".to_string())
                    } else {
                        None
                    },
                });
            }
            Err(e) => {
                checks.push(TroubleshootCheck {
                    id: "mdns_discovery".to_string(),
                    title: "mDNS wireless discovery".to_string(),
                    status: "warn".to_string(),
                    detail: e,
                    hint: Some("Restart ADB server to re-initialize mDNS discovery.".to_string()),
                    action: Some("restart_adb".to_string()),
                });
            }
        }

        let wifi_online = raw_devices
            .iter()
            .filter(|(s, st)| detect_transport(s) == "wifi" && st == "device")
            .count();
        let wifi_offline = raw_devices
            .iter()
            .filter(|(s, st)| detect_transport(s) == "wifi" && st != "device")
            .count();

        checks.push(TroubleshootCheck {
            id: "wifi_devices".to_string(),
            title: "Wireless devices".to_string(),
            status: if wifi_online > 0 {
                "ok"
            } else if wifi_offline > 0 {
                "warn"
            } else {
                "info"
            }
            .to_string(),
            detail: format!("{wifi_online} online, {wifi_offline} offline/unauthorized."),
            hint: if wifi_offline > 0 {
                Some("Offline wireless devices usually recover after restarting the ADB server or reconnecting to the current port.".to_string())
            } else {
                None
            },
            action: if wifi_offline > 0 {
                Some("restart_adb".to_string())
            } else {
                None
            },
        });
    } else {
        // Cable / USB diagnostics
        let usb_devices: Vec<&(String, String)> = raw_devices
            .iter()
            .filter(|(s, _)| detect_transport(s) == "usb")
            .collect();

        let online_usb = usb_devices.iter().filter(|(_, st)| st == "device").count();
        let unauth_usb = usb_devices
            .iter()
            .filter(|(_, st)| st == "unauthorized")
            .count();
        let offline_usb = usb_devices
            .iter()
            .filter(|(_, st)| st == "offline")
            .count();
        let no_perm_usb = usb_devices
            .iter()
            .filter(|(_, st)| st.to_ascii_lowercase().contains("permissions"))
            .count();

        if online_usb > 0 {
            checks.push(TroubleshootCheck {
                id: "usb_status".to_string(),
                title: "USB devices".to_string(),
                status: "ok".to_string(),
                detail: format!("{online_usb} USB device(s) connected and authorized."),
                hint: Some(
                    "You can also switch a USB device to Wi-Fi TCP/IP (port 5555) from here."
                        .to_string(),
                ),
                action: Some("enable_tcpip".to_string()),
            });
        } else if unauth_usb > 0 {
            checks.push(TroubleshootCheck {
                id: "usb_unauthorized".to_string(),
                title: "USB device unauthorized".to_string(),
                status: "warn".to_string(),
                detail: format!("{unauth_usb} USB device(s) waiting for RSA authorization."),
                hint: Some(
                    "Unlock the phone screen and tap 'Allow' on the 'Allow USB debugging?' prompt (check 'Always allow from this computer'). If no prompt appears, revoke USB debugging authorizations in Developer options and replug."
                        .to_string(),
                ),
                action: Some("restart_adb".to_string()),
            });
        } else if offline_usb > 0 {
            checks.push(TroubleshootCheck {
                id: "usb_offline".to_string(),
                title: "USB device offline".to_string(),
                status: "error".to_string(),
                detail: format!("{offline_usb} USB device(s) stuck in 'offline' state."),
                hint: Some(
                    "Restart the ADB server, then unplug and replug the USB cable."
                        .to_string(),
                ),
                action: Some("restart_adb".to_string()),
            });
        } else if no_perm_usb > 0 {
            checks.push(TroubleshootCheck {
                id: "usb_permissions".to_string(),
                title: "USB permission error".to_string(),
                status: "error".to_string(),
                detail: "ADB lacks permission to access the USB device.".to_string(),
                hint: Some(
                    "On Linux, install android udev rules and reload udev. On macOS/Windows, replug the cable and restart ADB server."
                        .to_string(),
                ),
                action: Some("restart_adb".to_string()),
            });
        } else {
            checks.push(TroubleshootCheck {
                id: "usb_none".to_string(),
                title: "No USB devices detected".to_string(),
                status: "warn".to_string(),
                detail: "ADB did not detect any Android device over USB.".to_string(),
                hint: Some(
                    "Try: (1) Use a data-capable USB cable (not charge-only), (2) Connect directly instead of through a passive hub, (3) Set USB mode to File Transfer (MTP), (4) Toggle USB debugging OFF and ON in Developer options, (5) Restart ADB server."
                        .to_string(),
                ),
                action: Some("restart_adb".to_string()),
            });
        }

        if has_no_route {
            checks.push(TroubleshootCheck {
                id: "server_log_usb".to_string(),
                title: "Recent ADB server errors".to_string(),
                status: "warn".to_string(),
                detail: "ADB server log contains recent network/daemon errors.".to_string(),
                hint: Some("Restarting the ADB server clears stale daemon state.".to_string()),
                action: Some("restart_adb".to_string()),
            });
        } else {
            checks.push(TroubleshootCheck {
                id: "server_log_usb".to_string(),
                title: "ADB server health".to_string(),
                status: "ok".to_string(),
                detail: if log_path.is_some() {
                    "No critical daemon errors in recent server log.".to_string()
                } else {
                    "ADB server responded normally.".to_string()
                },
                hint: None,
                action: None,
            });
        }
    }

    Ok(TroubleshootReport {
        mode: normalized_mode.to_string(),
        target: clean_target,
        adb_version,
        log_path,
        recent_errors,
        mdns_services,
        tcp_reachable,
        checks,
        log_tail,
    })
}
