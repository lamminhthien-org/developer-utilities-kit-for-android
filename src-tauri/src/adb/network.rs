use std::time::Duration;

use tauri::{AppHandle, Emitter};
use tokio::sync::watch;

use crate::adb::client::{run_adb, run_adb_shell};
use crate::models::{
    AppState, CommandResult, GpsLocation, NetworkDropConfig, NetworkDropEvent, NetworkState,
    NetworkThrottleStatus,
};

fn parse_bool_setting(val: &str) -> Option<bool> {
    match val.trim() {
        "1" | "true" => Some(true),
        "0" | "false" => Some(false),
        _ => None,
    }
}

async fn get_global_setting(adb_bin: &str, serial: &str, key: &str) -> Option<String> {
    let cmd = format!("settings get global {key}");
    let res = run_adb_shell(adb_bin, serial, &cmd).await.ok()?;
    if !res.success {
        return None;
    }
    let val = res.stdout.trim();
    if val.is_empty() || val.eq_ignore_ascii_case("null") {
        None
    } else {
        Some(val.to_string())
    }
}

pub async fn get_network_state(adb_bin: &str, serial: &str) -> Result<NetworkState, String> {
    let (wifi_raw, data_raw, airplane_raw, proxy_raw) = tokio::join!(
        get_global_setting(adb_bin, serial, "wifi_on"),
        get_global_setting(adb_bin, serial, "mobile_data"),
        get_global_setting(adb_bin, serial, "airplane_mode_on"),
        get_global_setting(adb_bin, serial, "http_proxy"),
    );

    let http_proxy = proxy_raw.filter(|p| p != ":0" && !p.is_empty());

    Ok(NetworkState {
        wifi_enabled: wifi_raw.as_deref().and_then(parse_bool_setting),
        data_enabled: data_raw.as_deref().and_then(parse_bool_setting),
        airplane_mode: airplane_raw.as_deref().and_then(parse_bool_setting),
        http_proxy,
    })
}

pub async fn set_wifi_enabled(
    adb_bin: &str,
    serial: &str,
    enabled: bool,
) -> Result<CommandResult, String> {
    let action = if enabled { "enable" } else { "disable" };
    let cmd = format!("svc wifi {action}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn set_data_enabled(
    adb_bin: &str,
    serial: &str,
    enabled: bool,
) -> Result<CommandResult, String> {
    let action = if enabled { "enable" } else { "disable" };
    let cmd = format!("svc data {action}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn set_airplane_mode(
    adb_bin: &str,
    serial: &str,
    enabled: bool,
) -> Result<CommandResult, String> {
    let val = if enabled { "1" } else { "0" };
    let action = if enabled { "enable" } else { "disable" };
    let setting_cmd = format!("settings put global airplane_mode_on {val}");
    let _ = run_adb_shell(adb_bin, serial, &setting_cmd).await?;

    let connectivity_cmd = format!("cmd connectivity airplane-mode {action}");
    let res = run_adb_shell(adb_bin, serial, &connectivity_cmd).await?;
    if res.success {
        return Ok(res);
    }

    // Fallback broadcast for older Android versions
    let broadcast_cmd = format!(
        "am broadcast -a android.intent.action.AIRPLANE_MODE --ez state {}",
        if enabled { "true" } else { "false" }
    );
    run_adb_shell(adb_bin, serial, &broadcast_cmd).await
}

pub async fn set_http_proxy(
    adb_bin: &str,
    serial: &str,
    proxy: Option<&str>,
) -> Result<CommandResult, String> {
    match proxy.map(str::trim).filter(|p| !p.is_empty()) {
        Some(p) => {
            let cmd = format!("settings put global http_proxy {p}");
            run_adb_shell(adb_bin, serial, &cmd).await
        }
        None => {
            for key in [
                "http_proxy",
                "global_http_proxy_host",
                "global_http_proxy_port",
                "global_http_proxy_exclusion_list",
                "global_proxy_pac_url",
            ] {
                let cmd = format!("settings delete global {key}");
                let _ = run_adb_shell(adb_bin, serial, &cmd).await;
            }
            run_adb_shell(adb_bin, serial, "settings put global http_proxy :0").await
        }
    }
}

pub async fn set_mock_gps(
    adb_bin: &str,
    serial: &str,
    location: &GpsLocation,
) -> Result<CommandResult, String> {
    let is_emulator = serial.starts_with("emulator-");
    let use_emu = match location.method.as_str() {
        "emu" => true,
        "broadcast" => false,
        _ => is_emulator,
    };

    if use_emu {
        let lng_str = location.lng.to_string();
        let lat_str = location.lat.to_string();
        let alt_str = location.altitude.map(|a| a.to_string());
        let mut args = vec!["-s", serial, "emu", "geo", "fix", &lng_str, &lat_str];
        if let Some(ref alt) = alt_str {
            args.push(alt);
        }
        run_adb(adb_bin, &args).await
    } else {
        let cmd = format!(
            "am broadcast -a com.developerutilitieskit.MOCK_LOCATION --ef lat {} --ef lng {}",
            location.lat, location.lng
        );
        let mut res = run_adb_shell(adb_bin, serial, &cmd).await?;
        if res.success {
            res.message = format!(
                "Broadcast sent ({}, {}). Note: real devices require a mock location receiver app set as the mock location provider in Developer Options.",
                location.lat, location.lng
            );
        }
        Ok(res)
    }
}

pub async fn get_timezone(adb_bin: &str, serial: &str) -> Result<Option<String>, String> {
    let res = run_adb_shell(adb_bin, serial, "getprop persist.sys.timezone").await?;
    if !res.success {
        return Err(res.message);
    }
    let tz = res.stdout.trim();
    if tz.is_empty() {
        Ok(None)
    } else {
        Ok(Some(tz.to_string()))
    }
}

pub async fn set_timezone(
    adb_bin: &str,
    serial: &str,
    timezone: &str,
) -> Result<CommandResult, String> {
    let tz = timezone.trim();
    if tz.is_empty() {
        return Err("Timezone cannot be empty".to_string());
    }

    let alarm_cmd = format!("cmd alarm set-timezone {tz}");
    let res = run_adb_shell(adb_bin, serial, &alarm_cmd).await?;
    if res.success {
        return Ok(res);
    }

    // Fallback for older Android versions
    let service_cmd = format!("service call alarm 3 s16 {tz}");
    let service_res = run_adb_shell(adb_bin, serial, &service_cmd).await?;
    let prop_cmd = format!("setprop persist.sys.timezone {tz}");
    let prop_res = run_adb_shell(adb_bin, serial, &prop_cmd).await?;

    if prop_res.success || service_res.success {
        Ok(CommandResult {
            success: true,
            message: format!("Timezone set to {tz} (fallback applied)"),
            stdout: prop_res.stdout,
            stderr: prop_res.stderr,
        })
    } else {
        Ok(prop_res)
    }
}

// ============================================================
// Network Throttle (Emulator) & Sudden Disconnect Simulator
// ============================================================

fn parse_first_u64(value: &str) -> Option<u64> {
    value
        .split_whitespace()
        .find_map(|tok| tok.replace(',', "").parse::<u64>().ok())
}

pub fn parse_emu_network_status(raw: &str) -> NetworkThrottleStatus {
    let mut download_bps = None;
    let mut upload_bps = None;
    let mut min_latency_ms = None;
    let mut max_latency_ms = None;

    for line in raw.lines() {
        let trimmed = line.trim();
        let lower = trimmed.to_ascii_lowercase();
        if let Some(rest) = lower.strip_prefix("download speed:") {
            download_bps = parse_first_u64(rest);
        } else if let Some(rest) = lower.strip_prefix("upload speed:") {
            upload_bps = parse_first_u64(rest);
        } else if let Some(rest) = lower.strip_prefix("minimum latency:") {
            min_latency_ms = parse_first_u64(rest);
        } else if let Some(rest) = lower.strip_prefix("maximum latency:") {
            max_latency_ms = parse_first_u64(rest);
        }
    }

    NetworkThrottleStatus {
        is_emulator: true,
        supported: true,
        download_bps,
        upload_bps,
        min_latency_ms,
        max_latency_ms,
        speed_preset: None,
        delay_preset: None,
        raw_output: raw.trim().to_string(),
    }
}

pub async fn get_network_throttle(
    adb_bin: &str,
    serial: &str,
) -> Result<NetworkThrottleStatus, String> {
    let is_emulator = serial.starts_with("emulator-");
    if !is_emulator {
        return Ok(NetworkThrottleStatus {
            is_emulator: false,
            supported: false,
            download_bps: None,
            upload_bps: None,
            min_latency_ms: None,
            max_latency_ms: None,
            speed_preset: None,
            delay_preset: None,
            raw_output: "Bandwidth/latency throttling via adb emu is only available on Android Emulators. Sudden Disconnect & Reconnect works on all devices.".to_string(),
        });
    }

    let res = run_adb(adb_bin, &["-s", serial, "emu", "network", "status"]).await?;
    if !res.success {
        return Err(if res.stderr.trim().is_empty() {
            res.message
        } else {
            res.stderr
        });
    }
    Ok(parse_emu_network_status(&res.stdout))
}

pub async fn set_network_throttle(
    adb_bin: &str,
    serial: &str,
    speed: Option<&str>,
    delay: Option<&str>,
) -> Result<NetworkThrottleStatus, String> {
    if !serial.starts_with("emulator-") {
        return Err(
            "Bandwidth/latency throttling via adb emu is only supported on Android Emulators. Use Sudden Disconnect & Reconnect for real devices."
                .to_string(),
        );
    }

    let speed_val = speed.map(str::trim).filter(|s| !s.is_empty());
    let delay_val = delay.map(str::trim).filter(|s| !s.is_empty());

    if let Some(s) = speed_val {
        let res = run_adb(adb_bin, &["-s", serial, "emu", "network", "speed", s]).await?;
        if !res.success || res.stdout.contains("KO:") {
            return Err(format!(
                "Failed to set network speed '{s}': {}",
                if res.stderr.trim().is_empty() {
                    res.stdout.trim()
                } else {
                    res.stderr.trim()
                }
            ));
        }
    }

    if let Some(d) = delay_val {
        let res = run_adb(adb_bin, &["-s", serial, "emu", "network", "delay", d]).await?;
        if !res.success || res.stdout.contains("KO:") {
            return Err(format!(
                "Failed to set network delay '{d}': {}",
                if res.stderr.trim().is_empty() {
                    res.stdout.trim()
                } else {
                    res.stderr.trim()
                }
            ));
        }
    }

    let mut status = get_network_throttle(adb_bin, serial).await?;
    status.speed_preset = speed_val.map(ToString::to_string);
    status.delay_preset = delay_val.map(ToString::to_string);
    Ok(status)
}

pub async fn reset_network_throttle(
    adb_bin: &str,
    serial: &str,
) -> Result<NetworkThrottleStatus, String> {
    set_network_throttle(adb_bin, serial, Some("full"), Some("none")).await
}

async fn apply_drop_state(adb_bin: &str, serial: &str, mode: &str, disconnected: bool) -> Result<CommandResult, String> {
    match mode {
        "wifi" => set_wifi_enabled(adb_bin, serial, !disconnected).await,
        "data" => set_data_enabled(adb_bin, serial, !disconnected).await,
        _ => set_airplane_mode(adb_bin, serial, disconnected).await,
    }
}

async fn sleep_interruptible(total_ms: u64, stop_rx: &mut watch::Receiver<bool>) -> bool {
    let mut remaining = total_ms;
    while remaining > 0 {
        if *stop_rx.borrow() {
            return true;
        }
        let step = remaining.min(100);
        tokio::select! {
            _ = tokio::time::sleep(Duration::from_millis(step)) => {
                remaining = remaining.saturating_sub(step);
            }
            _ = stop_rx.changed() => {
                if *stop_rx.borrow() {
                    return true;
                }
            }
        }
    }
    *stop_rx.borrow()
}

pub async fn stop_network_drop_sim(state: &AppState) {
    let mut guard = state.net_drop_stop_tx.lock().await;
    if let Some(tx) = guard.take() {
        let _ = tx.send(true);
    }
}

pub async fn start_network_drop_sim(
    app: AppHandle,
    state: &AppState,
    adb_bin: String,
    config: NetworkDropConfig,
) -> Result<(), String> {
    let mode = match config.mode.trim().to_ascii_lowercase().as_str() {
        "wifi" => "wifi".to_string(),
        "data" => "data".to_string(),
        "airplane" | "" => "airplane".to_string(),
        other => return Err(format!("Unsupported disconnect mode: {other}")),
    };
    let drop_ms = config.drop_duration_ms.clamp(200, 120_000);
    let cycles = config.cycles.clamp(1, 20);
    let gap_ms = config.reconnect_gap_ms.clamp(500, 60_000);
    let serial = config.serial;

    stop_network_drop_sim(state).await;

    let (stop_tx, mut stop_rx) = watch::channel(false);
    {
        let mut guard = state.net_drop_stop_tx.lock().await;
        *guard = Some(stop_tx);
    }
    let slot = state.net_drop_stop_tx.clone();

    tokio::spawn(async move {
        let mut cancelled = false;
        let mut had_error = false;
        let mode_label = match mode.as_str() {
            "wifi" => "Wi-Fi",
            "data" => "Mobile Data",
            _ => "Airplane Mode",
        };

        for cycle in 1..=cycles {
            if *stop_rx.borrow() {
                cancelled = true;
                break;
            }

            // 1. Disconnect
            if let Err(err) = apply_drop_state(&adb_bin, &serial, &mode, true).await {
                had_error = true;
                let _ = app.emit(
                    "network-drop-event",
                    NetworkDropEvent {
                        stage: "error".to_string(),
                        mode: mode.clone(),
                        current_cycle: cycle,
                        total_cycles: cycles,
                        remaining_ms: 0,
                        message: format!("Failed to disconnect via {mode_label}: {err}"),
                    },
                );
                break;
            }

            // 2. Hold disconnected with 200ms countdown ticks
            let mut remaining = drop_ms;
            while remaining > 0 {
                let _ = app.emit(
                    "network-drop-event",
                    NetworkDropEvent {
                        stage: "dropping".to_string(),
                        mode: mode.clone(),
                        current_cycle: cycle,
                        total_cycles: cycles,
                        remaining_ms: remaining,
                        message: format!(
                            "Cycle {cycle}/{cycles}: {mode_label} disconnected ({:.1}s left)",
                            remaining as f64 / 1000.0
                        ),
                    },
                );
                let step = remaining.min(200);
                if sleep_interruptible(step, &mut stop_rx).await {
                    cancelled = true;
                    break;
                }
                remaining = remaining.saturating_sub(step);
            }

            // 3. Always reconnect after drop (even if cancelled mid-drop)
            let _ = app.emit(
                "network-drop-event",
                NetworkDropEvent {
                    stage: "reconnecting".to_string(),
                    mode: mode.clone(),
                    current_cycle: cycle,
                    total_cycles: cycles,
                    remaining_ms: 0,
                    message: format!("Cycle {cycle}/{cycles}: Restoring {mode_label}..."),
                },
            );
            let _ = apply_drop_state(&adb_bin, &serial, &mode, false).await;

            if cancelled {
                break;
            }

            // 4. Optional gap between cycles
            if cycle < cycles {
                let mut wait_rem = gap_ms;
                while wait_rem > 0 {
                    let _ = app.emit(
                        "network-drop-event",
                        NetworkDropEvent {
                            stage: "waiting".to_string(),
                            mode: mode.clone(),
                            current_cycle: cycle,
                            total_cycles: cycles,
                            remaining_ms: wait_rem,
                            message: format!(
                                "Cycle {cycle}/{cycles} reconnected — next drop in {:.1}s",
                                wait_rem as f64 / 1000.0
                            ),
                        },
                    );
                    let step = wait_rem.min(250);
                    if sleep_interruptible(step, &mut stop_rx).await {
                        cancelled = true;
                        break;
                    }
                    wait_rem = wait_rem.saturating_sub(step);
                }
                if cancelled {
                    break;
                }
            }
        }

        // Clear stop handle
        {
            let mut guard = slot.lock().await;
            guard.take();
        }

        if cancelled {
            let _ = app.emit(
                "network-drop-event",
                NetworkDropEvent {
                    stage: "cancelled".to_string(),
                    mode,
                    current_cycle: 0,
                    total_cycles: cycles,
                    remaining_ms: 0,
                    message: format!("Simulation cancelled — {mode_label} restored."),
                },
            );
        } else if !had_error {
            let _ = app.emit(
                "network-drop-event",
                NetworkDropEvent {
                    stage: "completed".to_string(),
                    mode,
                    current_cycle: cycles,
                    total_cycles: cycles,
                    remaining_ms: 0,
                    message: format!(
                        "Completed {cycles} disconnect/reconnect cycle{} ({:.1}s drop each).",
                        if cycles == 1 { "" } else { "s" },
                        drop_ms as f64 / 1000.0
                    ),
                },
            );
        }
    });

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_full_emu_network_status() {
        let raw = "\
Current network status:
  download speed:          0 bits/s (0.0 KB/s)
  upload speed:            0 bits/s (0.0 KB/s)
  minimum latency:  0 ms
  maximum latency:  0 ms
OK
";
        let status = parse_emu_network_status(raw);
        assert!(status.is_emulator);
        assert!(status.supported);
        assert_eq!(status.download_bps, Some(0));
        assert_eq!(status.upload_bps, Some(0));
        assert_eq!(status.min_latency_ms, Some(0));
        assert_eq!(status.max_latency_ms, Some(0));
    }

    #[test]
    fn parses_throttled_emu_network_status() {
        let raw = "\
Current network status:
  download speed:     240000 bits/s (30.0 KB/s)
  upload speed:       120000 bits/s (15.0 KB/s)
  minimum latency:  150 ms
  maximum latency:  550 ms
OK
";
        let status = parse_emu_network_status(raw);
        assert_eq!(status.download_bps, Some(240_000));
        assert_eq!(status.upload_bps, Some(120_000));
        assert_eq!(status.min_latency_ms, Some(150));
        assert_eq!(status.max_latency_ms, Some(550));
    }
}
