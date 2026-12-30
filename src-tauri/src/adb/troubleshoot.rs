use crate::adb::client::run_adb;
use crate::adb::devices::{detect_transport, parse_devices_output};
use crate::adb::wifi_qr::list_mdns_services;
use crate::models::{CommandResult, TroubleshootCheck, TroubleshootReport};
use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::Duration;
use tokio::net::TcpStream;
use tokio::time::timeout;

/// Attempts to locate the active ADB server log file on the current OS.
pub fn find_adb_log_path() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    #[cfg(unix)]
    {
        let uid = unsafe { libc_geteuid() };
        let log_name = format!("adb.{uid}.log");
        if let Ok(tmpdir) = std::env::var("TMPDIR") {
            candidates.push(PathBuf::from(tmpdir).join(&log_name));
        }
        candidates.push(PathBuf::from("/tmp").join(&log_name));

        // On macOS, the adb server may have been started from a shell with a
        // different TMPDIR (e.g. /var/folders/.../T/adb.<uid>.log).
        #[cfg(target_os = "macos")]
        {
            if let Ok(out) = std::process::Command::new("getconf")
                .arg("DARWIN_USER_TEMP_DIR")
                .output()
            {
                if out.status.success() {
                    let dir = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !dir.is_empty() {
                        candidates.push(PathBuf::from(dir).join(&log_name));
                    }
                }
            }
        }
    }

    #[cfg(windows)]
    {
        if let Ok(temp) = std::env::var("TEMP") {
            candidates.push(PathBuf::from(temp).join("adb.log"));
        }
        if let Ok(tmp) = std::env::var("TMP") {
            candidates.push(PathBuf::from(tmp).join("adb.log"));
        }
    }

    candidates
        .into_iter()
        .find(|p| p.is_file())
}

#[cfg(unix)]
unsafe fn libc_geteuid() -> u32 {
    extern "C" {
        fn geteuid() -> u32;
    }
    geteuid()
}

/// Reads the last `max_lines` lines of the ADB server log file if present.
pub fn read_adb_log_tail(max_lines: usize) -> (Option<String>, Vec<String>) {
    let Some(path) = find_adb_log_path() else {
        return (None, Vec::new());
    };
    let path_str = path.display().to_string();
    let Ok(contents) = std::fs::read_to_string(&path) else {
        return (Some(path_str), Vec::new());
    };
    let lines: Vec<String> = contents.lines().map(|l| l.to_string()).collect();
    let start = lines.len().saturating_sub(max_lines);
    (Some(path_str), lines[start..].to_vec())
}

/// Filters recent ADB server log lines for notable connectivity / pairing errors.
pub fn extract_recent_errors(lines: &[String]) -> Vec<String> {
    let mut errors = Vec::new();
    for line in lines.iter().rev() {
        let lower = line.to_ascii_lowercase();
        let is_relevant = lower.contains("no route to host")
            || lower.contains("failed to connect")
            || lower.contains("connection refused")
            || lower.contains("pairing_client")
            || lower.contains("certificate_unknown")
            || lower.contains("protocol fault")
            || lower.contains("unable to start pairingclient");
        if is_relevant {
            errors.push(line.clone());
            if errors.len() >= 10 {
                break;
            }
        }
    }
    errors.reverse();
    errors
}

/// Enriches a failed `adb pair` / `adb connect` `CommandResult` with the real
/// underlying error from the ADB server log when `adb` hides it behind a
/// `protocol fault` message.
pub fn enrich_adb_error(res: &mut CommandResult) {
    let combined = format!("{}\n{}", res.stdout, res.stderr).to_ascii_lowercase();
    if !combined.contains("protocol fault") && !combined.contains("undefined error: 0") {
        return;
    }

    let (_, tail) = read_adb_log_tail(40);
    let recent = extract_recent_errors(&tail);
    let has_no_route = recent
        .iter()
        .any(|l| l.to_ascii_lowercase().contains("no route to host"));

    if has_no_route {
        let extra = "Root cause from ADB server log: 'No route to host' (often caused by a stale ADB server or macOS Local Network privacy blocking the process that spawned adb). Try restarting the ADB server via Troubleshoot.";
        if !res.message.contains("No route to host") {
            res.message = format!("{}\n{}", res.message, extra);
        }
        if !res.stderr.contains("No route to host") {
            res.stderr = if res.stderr.is_empty() {
                extra.to_string()
            } else {
                format!("{}\n{}", res.stderr, extra)
            };
        }
    } else if let Some(last) = recent.last() {
        let extra = format!("ADB server log detail: {last}");
        if !res.message.contains(last) {
            res.message = format!("{}\n{}", res.message, extra);
        }
    }
}

/// Restarts the ADB daemon (`adb kill-server` then `adb start-server`).
pub async fn restart_adb_server(adb_bin: &str) -> Result<CommandResult, String> {
    let kill_res = run_adb(adb_bin, &["kill-server"]).await?;
    tokio::time::sleep(Duration::from_millis(350)).await;
    let start_res = run_adb(adb_bin, &["start-server"]).await?;

    let mut stdout_parts = Vec::new();
    if !kill_res.stdout.is_empty() {
        stdout_parts.push(format!("kill-server: {}", kill_res.stdout));
    }
    if !start_res.stdout.is_empty() {
        stdout_parts.push(format!("start-server: {}", start_res.stdout));
    }

    let mut stderr_parts = Vec::new();
    if !kill_res.stderr.is_empty() {
        stderr_parts.push(format!("kill-server: {}", kill_res.stderr));
    }
    if !start_res.stderr.is_empty() {
        stderr_parts.push(format!("start-server: {}", start_res.stderr));
    }

    let success = start_res.success;
    let message = if success {
        "ADB server restarted successfully.".to_string()
    } else if !start_res.message.is_empty() {
        format!("Failed to restart ADB server: {}", start_res.message)
    } else {
        "Failed to restart ADB server.".to_string()
    };

    Ok(CommandResult {
        success,
        message,
        stdout: stdout_parts.join("\n"),
        stderr: stderr_parts.join("\n"),
    })
}

/// Switches a USB-connected device to TCP/IP mode on the specified port (default 5555).
pub async fn reset_usb_tcpip(
    adb_bin: &str,
    serial: &str,
    port: u16,
) -> Result<CommandResult, String> {
    let port_str = port.to_string();
    run_adb(adb_bin, &["-s", serial, "tcpip", &port_str]).await
}

/// Probes TCP reachability for a `host:port` target string.
pub async fn probe_tcp_target(target: &str) -> Result<(), String> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Err("Empty target address".to_string());
    }

    let connect_fut = async {
        if let Ok(addr) = trimmed.parse::<SocketAddr>() {
            TcpStream::connect(addr).await
        } else {
            TcpStream::connect(trimmed).await
        }
    };

    match timeout(Duration::from_millis(2500), connect_fut).await {
        Ok(Ok(_stream)) => Ok(()),
        Ok(Err(e)) => Err(e.to_string()),
        Err(_) => Err("Connection timed out after 2.5s".to_string()),
    }
}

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_recent_errors() {
        let lines = vec![
            "12-31 00:10:00 info normal log".to_string(),
            "12-31 00:13:12 W adb : network.cpp:149 failed to connect to '192.168.100.99:33073': No route to host".to_string(),
            "12-31 00:13:12 E adb : pairing_client.cpp:119 Unable to start PairingClient connection".to_string(),
            "12-31 00:13:13 I adb : transport ok".to_string(),
        ];
        let errors = extract_recent_errors(&lines);
        assert_eq!(errors.len(), 2);
        assert!(errors[0].contains("No route to host"));
        assert!(errors[1].contains("Unable to start PairingClient"));
    }

    #[test]
    fn test_enrich_adb_error_skips_unrelated() {
        let mut res = CommandResult {
            success: false,
            message: "Wrong password".to_string(),
            stdout: String::new(),
            stderr: "Failed: Wrong password".to_string(),
        };
        enrich_adb_error(&mut res);
        assert_eq!(res.message, "Wrong password");
    }
}
