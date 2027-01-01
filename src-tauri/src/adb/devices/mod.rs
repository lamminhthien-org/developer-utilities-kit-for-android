mod parsers;

pub use parsers::{
    detect_transport, parse_battery, parse_devices_output, parse_wifi_ip, parse_wm_density,
    parse_wm_size,
};

use crate::adb::client::{run_adb, run_adb_shell};
use crate::models::{CommandResult, DeviceInfo};
use std::process::Stdio;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use tokio::task::JoinSet;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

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
