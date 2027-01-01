use crate::adb::client::{run_adb, run_adb_shell};
use crate::models::{CommandResult, GpsLocation, NetworkState};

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
