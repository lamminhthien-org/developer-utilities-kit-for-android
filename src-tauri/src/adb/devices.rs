use crate::adb::client::{run_adb, run_adb_shell};
use crate::models::{CommandResult, DeviceInfo};
use once_cell::sync::Lazy;
use regex::Regex;
use std::process::Stdio;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use tokio::task::JoinSet;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

static INET_IP_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"inet\s+(\d{1,3}(?:\.\d{1,3}){3})/\d+").unwrap());

pub fn detect_transport(serial: &str) -> String {
    if serial.starts_with("emulator-") {
        "emulator".to_string()
    } else if serial.contains(':') || serial.contains("._adb-tls-connect") {
        "wifi".to_string()
    } else {
        "usb".to_string()
    }
}

pub fn parse_devices_output(output: &str) -> Vec<(String, String)> {
    let mut devices = Vec::new();
    for line in output.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty()
            || trimmed.starts_with("List of devices")
            || trimmed.starts_with('*')
        {
            continue;
        }
        let mut parts = trimmed.split_whitespace();
        if let (Some(serial), Some(state)) = (parts.next(), parts.next()) {
            devices.push((serial.to_string(), state.to_string()));
        }
    }
    devices
}

/// Parses `dumpsys battery` output into `(level, is_charging)`.
pub fn parse_battery(output: &str) -> (Option<i32>, Option<bool>) {
    let mut level: Option<i32> = None;
    let mut ac_powered = false;
    let mut usb_powered = false;
    let mut wireless_powered = false;
    let mut saw_power_flag = false;
    let mut status_charging: Option<bool> = None;

    for line in output.lines() {
        let trimmed = line.trim();
        if let Some((key, val)) = trimmed.split_once(':') {
            let k = key.trim().to_ascii_lowercase();
            let v = val.trim().to_ascii_lowercase();
            match k.as_str() {
                "level" => {
                    level = v.parse::<i32>().ok();
                }
                "ac powered" => {
                    saw_power_flag = true;
                    ac_powered = v == "true";
                }
                "usb powered" => {
                    saw_power_flag = true;
                    usb_powered = v == "true";
                }
                "wireless powered" => {
                    saw_power_flag = true;
                    wireless_powered = v == "true";
                }
                "status" => {
                    // Android BatteryManager: 2 = CHARGING, 5 = FULL
                    if let Ok(code) = v.parse::<i32>() {
                        status_charging = Some(code == 2 || code == 5);
                    }
                }
                _ => {}
            }
        }
    }

    let charging = if saw_power_flag {
        Some(ac_powered || usb_powered || wireless_powered)
    } else {
        status_charging
    };

    (level, charging)
}

/// Parses `wm size` output into `(physical_size, override_size)`.
pub fn parse_wm_size(output: &str) -> (Option<String>, Option<String>) {
    let mut physical = None;
    let mut override_size = None;

    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Physical size:") {
            let val = rest.trim();
            if !val.is_empty() {
                physical = Some(val.to_string());
            }
        } else if let Some(rest) = trimmed.strip_prefix("Override size:") {
            let val = rest.trim();
            if !val.is_empty() {
                override_size = Some(val.to_string());
            }
        }
    }

    (physical, override_size)
}

/// Parses `wm density` output into `(physical_density, override_density)`.
pub fn parse_wm_density(output: &str) -> (Option<i32>, Option<i32>) {
    let mut physical = None;
    let mut override_density = None;

    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Physical density:") {
            physical = rest.trim().parse::<i32>().ok();
        } else if let Some(rest) = trimmed.strip_prefix("Override density:") {
            override_density = rest.trim().parse::<i32>().ok();
        }
    }

    (physical, override_density)
}

pub fn parse_wifi_ip(output: &str) -> Option<String> {
    INET_IP_RE
        .captures(output)
        .and_then(|caps| caps.get(1))
        .map(|m| m.as_str().to_string())
}

async fn getprop(adb_bin: &str, serial: &str, prop: &str) -> Option<String> {
    let cmd = format!("getprop {prop}");
    let res = run_adb_shell(adb_bin, serial, &cmd).await.ok()?;
    if !res.success || res.stdout.is_empty() {
        return None;
    }
    Some(res.stdout)
}

/// Fetches detailed metadata for a single device.
pub async fn get_device_details(
    adb_bin: &str,
    serial: &str,
    state: &str,
) -> Result<DeviceInfo, String> {
    let transport = detect_transport(serial);

    if state != "device" {
        return Ok(DeviceInfo {
            serial: serial.to_string(),
            state: state.to_string(),
            transport,
            model: None,
            manufacturer: None,
            android_version: None,
            sdk_int: None,
            battery_level: None,
            battery_charging: None,
            resolution: None,
            density: None,
            ip_address: None,
        });
    }

    let (
        model,
        manufacturer,
        android_version,
        sdk_str,
        battery_res,
        wm_size_res,
        wm_density_res,
        ip_res,
    ) = tokio::join!(
        getprop(adb_bin, serial, "ro.product.model"),
        getprop(adb_bin, serial, "ro.product.manufacturer"),
        getprop(adb_bin, serial, "ro.build.version.release"),
        getprop(adb_bin, serial, "ro.build.version.sdk"),
        run_adb_shell(adb_bin, serial, "dumpsys battery"),
        run_adb_shell(adb_bin, serial, "wm size"),
        run_adb_shell(adb_bin, serial, "wm density"),
        run_adb_shell(adb_bin, serial, "ip -f inet addr show wlan0"),
    );

    let sdk_int = sdk_str.and_then(|s| s.parse::<i32>().ok());

    let (battery_level, battery_charging) = battery_res
        .ok()
        .filter(|r| r.success)
        .map(|r| parse_battery(&r.stdout))
        .unwrap_or((None, None));

    let (phys_size, over_size) = wm_size_res
        .ok()
        .filter(|r| r.success)
        .map(|r| parse_wm_size(&r.stdout))
        .unwrap_or((None, None));
    let resolution = over_size.or(phys_size);

    let (phys_density, over_density) = wm_density_res
        .ok()
        .filter(|r| r.success)
        .map(|r| parse_wm_density(&r.stdout))
        .unwrap_or((None, None));
    let density = over_density.or(phys_density);

    let ip_address = ip_res
        .ok()
        .filter(|r| r.success)
        .and_then(|r| parse_wifi_ip(&r.stdout));

    Ok(DeviceInfo {
        serial: serial.to_string(),
        state: state.to_string(),
        transport,
        model,
        manufacturer,
        android_version,
        sdk_int,
        battery_level,
        battery_charging,
        resolution,
        density,
        ip_address,
    })
}

/// Lists all attached ADB devices and gathers details concurrently for online devices.
pub async fn list_devices(adb_bin: &str) -> Result<Vec<DeviceInfo>, String> {
    let result = run_adb(adb_bin, &["devices", "-l"]).await?;
    if !result.success {
        return Err(result.message);
    }

    let raw_devices = parse_devices_output(&result.stdout);
    let mut set = JoinSet::new();

    for (idx, (serial, state)) in raw_devices.into_iter().enumerate() {
        let bin = adb_bin.to_string();
        set.spawn(async move {
            let info = get_device_details(&bin, &serial, &state).await;
            (idx, serial, state, info)
        });
    }

    let mut indexed = Vec::new();
    while let Some(joined) = set.join_next().await {
        if let Ok((idx, serial, state, info_res)) = joined {
            let info = info_res.unwrap_or_else(|_| DeviceInfo {
                transport: detect_transport(&serial),
                serial,
                state,
                model: None,
                manufacturer: None,
                android_version: None,
                sdk_int: None,
                battery_level: None,
                battery_charging: None,
                resolution: None,
                density: None,
                ip_address: None,
            });
            indexed.push((idx, info));
        }
    }

    indexed.sort_by_key(|(idx, _)| *idx);
    Ok(indexed.into_iter().map(|(_, info)| info).collect())
}

async fn emit_devices(app: &AppHandle, adb_bin: &str) {
    if let Ok(devices) = list_devices(adb_bin).await {
        let _ = app.emit("devices-changed", devices);
    }
}

/// Spawns a background task watching `adb track-devices` (with polling fallback).
pub fn spawn_device_tracker(app: AppHandle, adb_bin: String) {
    tokio::spawn(async move {
        let mut cmd = Command::new(&adb_bin);
        cmd.arg("track-devices")
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        #[cfg(target_os = "windows")]
        cmd.creation_flags(CREATE_NO_WINDOW);

        let spawned = cmd.spawn();
        if let Ok(mut child) = spawned {
            if let Some(mut stdout) = child.stdout.take() {
                let mut len_buf = [0u8; 4];
                loop {
                    if stdout.read_exact(&mut len_buf).await.is_err() {
                        break;
                    }
                    let Ok(len_str) = std::str::from_utf8(&len_buf) else {
                        break;
                    };
                    let Ok(payload_len) = usize::from_str_radix(len_str, 16) else {
                        break;
                    };
                    if payload_len > 0 {
                        let mut payload = vec![0u8; payload_len];
                        if stdout.read_exact(&mut payload).await.is_err() {
                            break;
                        }
                    }
                    emit_devices(&app, &adb_bin).await;
                }
            }
            let _ = child.kill().await;
        }

        // Fallback: poll every 2 seconds if track-devices exits or fails to frame.
        let mut last_snapshot: Option<Vec<(String, String)>> = None;
        loop {
            if let Ok(result) = run_adb(&adb_bin, &["devices", "-l"]).await {
                if result.success {
                    let snapshot = parse_devices_output(&result.stdout);
                    if last_snapshot.as_ref() != Some(&snapshot) {
                        last_snapshot = Some(snapshot);
                        emit_devices(&app, &adb_bin).await;
                    }
                }
            }
            tokio::time::sleep(Duration::from_secs(2)).await;
        }
    });
}

fn is_wifi_connect_success(result: &CommandResult) -> bool {
    let combined = format!("{}\n{}", result.stdout, result.stderr).to_lowercase();
    if combined.contains("failed to connect")
        || combined.contains("cannot connect")
        || combined.contains("unable to connect")
        || combined.contains("failed:")
        || combined.contains("connection refused")
    {
        return false;
    }
    result.success
        && (combined.contains("connected to") || combined.contains("already connected to"))
}

fn is_wifi_pair_success(result: &CommandResult) -> bool {
    let combined = format!("{}\n{}", result.stdout, result.stderr).to_lowercase();
    if combined.contains("failed") || combined.contains("error") {
        return false;
    }
    result.success && combined.contains("successfully paired")
}

pub async fn wifi_connect(adb_bin: &str, address: &str) -> Result<CommandResult, String> {
    let mut res = run_adb(adb_bin, &["connect", address]).await?;
    res.success = is_wifi_connect_success(&res);
    if !res.success {
        crate::adb::troubleshoot::enrich_adb_error(&mut res);
    }
    Ok(res)
}

pub async fn wifi_disconnect(adb_bin: &str, address: &str) -> Result<CommandResult, String> {
    run_adb(adb_bin, &["disconnect", address]).await
}

pub async fn wifi_pair(
    adb_bin: &str,
    address: &str,
    code: &str,
) -> Result<CommandResult, String> {
    let mut res = run_adb(adb_bin, &["pair", address, code]).await?;
    res.success = is_wifi_pair_success(&res);
    if !res.success {
        crate::adb::troubleshoot::enrich_adb_error(&mut res);
    }
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_wm_size() {
        let output = "Physical size: 1080x2400\nOverride size: 720x1600\n";
        assert_eq!(
            parse_wm_size(output),
            (Some("1080x2400".to_string()), Some("720x1600".to_string()))
        );

        let physical_only = "Physical size: 1440x3200\n";
        assert_eq!(
            parse_wm_size(physical_only),
            (Some("1440x3200".to_string()), None)
        );
    }

    #[test]
    fn test_parse_wm_density() {
        let output = "Physical density: 420\nOverride density: 360\n";
        assert_eq!(parse_wm_density(output), (Some(420), Some(360)));

        let physical_only = "Physical density: 480\n";
        assert_eq!(parse_wm_density(physical_only), (Some(480), None));
    }

    #[test]
    fn test_parse_battery() {
        let charging_output = "\
Current Battery Service state:
  AC powered: false
  USB powered: true
  Wireless powered: false
  status: 2
  level: 85
";
        assert_eq!(parse_battery(charging_output), (Some(85), Some(true)));

        let discharging_output = "\
Current Battery Service state:
  AC powered: false
  USB powered: false
  Wireless powered: false
  status: 3
  level: 42
";
        assert_eq!(parse_battery(discharging_output), (Some(42), Some(false)));

        let status_only = "  level: 100\n  status: 5\n";
        assert_eq!(parse_battery(status_only), (Some(100), Some(true)));
    }

    #[test]
    fn test_wifi_connect_and_pair_status() {
        let failed = CommandResult {
            success: true,
            message: "ok".to_string(),
            stdout: "failed to connect to '127.0.0.1:1': Connection refused".to_string(),
            stderr: String::new(),
        };
        assert!(!is_wifi_connect_success(&failed));

        let ok = CommandResult {
            success: true,
            message: "ok".to_string(),
            stdout: "connected to 192.168.1.10:5555".to_string(),
            stderr: String::new(),
        };
        assert!(is_wifi_connect_success(&ok));

        let pair_fail = CommandResult {
            success: true,
            message: "ok".to_string(),
            stdout: "Failed: Wrong password or connection was dropped.".to_string(),
            stderr: String::new(),
        };
        assert!(!is_wifi_pair_success(&pair_fail));

        let pair_ok = CommandResult {
            success: true,
            message: "ok".to_string(),
            stdout: "Successfully paired to 192.168.1.10:37123 [guid=adb-123]".to_string(),
            stderr: String::new(),
        };
        assert!(is_wifi_pair_success(&pair_ok));
    }
}
