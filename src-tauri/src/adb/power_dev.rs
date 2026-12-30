use serde::{Deserialize, Serialize};

use crate::adb::client::run_adb_shell;
use crate::models::CommandResult;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatteryStatus {
    pub level: Option<i32>,
    pub scale: Option<i32>,
    pub status: Option<String>,
    pub health: Option<String>,
    pub temperature_c: Option<f64>,
    pub ac_powered: bool,
    pub usb_powered: bool,
    pub wireless_powered: bool,
    pub raw: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DozeStatus {
    pub deep_state: String,
    pub light_state: String,
    pub raw: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DevOptionsState {
    pub window_animation_scale: Option<f64>,
    pub transition_animation_scale: Option<f64>,
    pub animator_duration_scale: Option<f64>,
    /// "yes" | "no" | "auto" | "unknown"
    pub dark_mode: String,
    pub font_scale: Option<f64>,
    pub show_touches: bool,
    pub pointer_location: bool,
    pub stay_awake: bool,
}

const VALID_STANDBY_BUCKETS: &[&str] = &[
    "active",
    "working_set",
    "frequent",
    "rare",
    "restricted",
];

fn validate_package_name(package_name: &str) -> Result<String, String> {
    let trimmed = package_name.trim();
    if trimmed.is_empty() {
        return Err("Package name cannot be empty".to_string());
    }
    let valid = trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'));
    if !valid {
        return Err(format!("Invalid package name: {trimmed}"));
    }
    Ok(trimmed.to_string())
}

fn map_battery_status_code(raw: &str) -> String {
    match raw.trim() {
        "1" => "Unknown".to_string(),
        "2" => "Charging".to_string(),
        "3" => "Discharging".to_string(),
        "4" => "Not charging".to_string(),
        "5" => "Full".to_string(),
        other => other.to_string(),
    }
}

fn map_battery_health_code(raw: &str) -> String {
    match raw.trim() {
        "1" => "Unknown".to_string(),
        "2" => "Good".to_string(),
        "3" => "Overheat".to_string(),
        "4" => "Dead".to_string(),
        "5" => "Over voltage".to_string(),
        "6" => "Unspecified failure".to_string(),
        "7" => "Cold".to_string(),
        other => other.to_string(),
    }
}

fn parse_bool_field(val: &str) -> bool {
    matches!(val.trim().to_ascii_lowercase().as_str(), "true" | "1" | "yes")
}

fn parse_battery_status(raw: &str) -> BatteryStatus {
    let mut level = None;
    let mut scale = None;
    let mut status = None;
    let mut health = None;
    let mut temperature_c = None;
    let mut ac_powered = false;
    let mut usb_powered = false;
    let mut wireless_powered = false;

    for line in raw.lines() {
        let trimmed = line.trim();
        let Some((key, value)) = trimmed.split_once(':') else {
            continue;
        };
        let key = key.trim().to_ascii_lowercase();
        let val = value.trim();

        match key.as_str() {
            "level" => level = val.parse::<i32>().ok(),
            "scale" => scale = val.parse::<i32>().ok(),
            "status" => status = Some(map_battery_status_code(val)),
            "health" => health = Some(map_battery_health_code(val)),
            "temperature" => {
                temperature_c = val.parse::<i32>().ok().map(|t| t as f64 / 10.0);
            }
            "ac powered" => ac_powered = parse_bool_field(val),
            "usb powered" => usb_powered = parse_bool_field(val),
            "wireless powered" => wireless_powered = parse_bool_field(val),
            _ => {}
        }
    }

    BatteryStatus {
        level,
        scale,
        status,
        health,
        temperature_c,
        ac_powered,
        usb_powered,
        wireless_powered,
        raw: raw.to_string(),
    }
}

fn extract_state_token(text: &str, key: &str) -> Option<String> {
    let idx = text.find(key)?;
    let rest = &text[idx + key.len()..];
    let token: String = rest
        .chars()
        .take_while(|c| !c.is_whitespace() && *c != ',' && *c != ';')
        .collect();
    if token.is_empty() {
        None
    } else {
        Some(token)
    }
}

fn parse_doze_status(raw: &str) -> DozeStatus {
    let deep_state = extract_state_token(raw, "mState=").unwrap_or_else(|| "UNKNOWN".to_string());
    let light_state =
        extract_state_token(raw, "mLightState=").unwrap_or_else(|| "UNKNOWN".to_string());

    DozeStatus {
        deep_state,
        light_state,
        raw: raw.to_string(),
    }
}

fn parse_standby_bucket(raw: &str) -> String {
    let token = raw
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or("")
        .to_ascii_lowercase();

    match token.as_str() {
        "5" | "exempted" => "exempted".to_string(),
        "10" | "active" => "active".to_string(),
        "20" | "working_set" => "working_set".to_string(),
        "30" | "frequent" => "frequent".to_string(),
        "40" | "rare" => "rare".to_string(),
        "45" | "restricted" => "restricted".to_string(),
        "50" | "never" => "never".to_string(),
        "" => "unknown".to_string(),
        other => other.to_string(),
    }
}

fn parse_dark_mode(raw: &str) -> String {
    let lower = raw.trim().to_ascii_lowercase();
    if lower.contains("yes") {
        "yes".to_string()
    } else if lower.contains("no") {
        "no".to_string()
    } else if lower.contains("auto") {
        "auto".to_string()
    } else {
        "unknown".to_string()
    }
}

fn parse_opt_f64(raw: &str) -> Option<f64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("null") {
        return None;
    }
    trimmed.parse::<f64>().ok()
}

fn parse_bool_nonzero(raw: &str) -> bool {
    let trimmed = raw.trim();
    trimmed.parse::<i32>().map(|v| v > 0).unwrap_or(false)
}

fn format_scale(scale: f64) -> String {
    let formatted = format!("{scale:.2}");
    let trimmed = formatted.trim_end_matches('0').trim_end_matches('.');
    if trimmed.is_empty() {
        "0".to_string()
    } else {
        trimmed.to_string()
    }
}

async fn run_setting_get(adb_bin: &str, serial: &str, namespace: &str, key: &str) -> String {
    let cmd = format!("settings get {namespace} {key}");
    match run_adb_shell(adb_bin, serial, &cmd).await {
        Ok(res) if res.success => res.stdout,
        _ => String::new(),
    }
}

pub async fn get_battery_status(adb_bin: &str, serial: &str) -> Result<BatteryStatus, String> {
    let res = run_adb_shell(adb_bin, serial, "dumpsys battery").await?;
    if !res.success {
        return Err(res.message);
    }
    Ok(parse_battery_status(&res.stdout))
}

pub async fn set_battery_simulation(
    adb_bin: &str,
    serial: &str,
    level: Option<i32>,
    charging: Option<bool>,
    temp_tenths_c: Option<i32>,
) -> Result<CommandResult, String> {
    let mut cmds: Vec<String> = Vec::new();

    if let Some(lvl) = level {
        let clamped = lvl.clamp(0, 100);
        cmds.push(format!("dumpsys battery set level {clamped}"));
    }

    if let Some(is_charging) = charging {
        if is_charging {
            cmds.push("dumpsys battery set ac 1".to_string());
            cmds.push("dumpsys battery set usb 1".to_string());
            cmds.push("dumpsys battery set wireless 0".to_string());
            cmds.push("dumpsys battery set status 2".to_string());
        } else {
            cmds.push("dumpsys battery set ac 0".to_string());
            cmds.push("dumpsys battery set usb 0".to_string());
            cmds.push("dumpsys battery set wireless 0".to_string());
            cmds.push("dumpsys battery set status 3".to_string());
        }
    }

    if let Some(temp) = temp_tenths_c {
        cmds.push(format!("dumpsys battery set temp {temp}"));
    }

    if cmds.is_empty() {
        return Err("No battery simulation parameters provided".to_string());
    }

    let mut stdouts = Vec::new();
    let mut stderrs = Vec::new();
    for cmd in &cmds {
        let res = run_adb_shell(adb_bin, serial, cmd).await?;
        if !res.stdout.is_empty() {
            stdouts.push(res.stdout);
        }
        if !res.stderr.is_empty() {
            stderrs.push(res.stderr);
        }
        if !res.success {
            return Ok(CommandResult {
                success: false,
                message: res.message,
                stdout: stdouts.join("\n"),
                stderr: stderrs.join("\n"),
            });
        }
    }

    Ok(CommandResult {
        success: true,
        message: "Battery simulation applied".to_string(),
        stdout: stdouts.join("\n"),
        stderr: stderrs.join("\n"),
    })
}

pub async fn reset_battery_simulation(
    adb_bin: &str,
    serial: &str,
) -> Result<CommandResult, String> {
    run_adb_shell(adb_bin, serial, "dumpsys battery reset").await
}

pub async fn get_doze_status(adb_bin: &str, serial: &str) -> Result<DozeStatus, String> {
    let res = run_adb_shell(adb_bin, serial, "dumpsys deviceidle").await?;
    if !res.success {
        return Err(res.message);
    }
    Ok(parse_doze_status(&res.stdout))
}

pub async fn set_doze_action(
    adb_bin: &str,
    serial: &str,
    action: &str,
) -> Result<CommandResult, String> {
    let cmd = match action.trim() {
        "force_idle" => "dumpsys deviceidle force-idle",
        "step" => "dumpsys deviceidle step",
        "unforce" => "dumpsys deviceidle unforce",
        "enable" => "dumpsys deviceidle enable",
        "disable" => "dumpsys deviceidle disable",
        other => return Err(format!("Unsupported doze action: {other}")),
    };
    run_adb_shell(adb_bin, serial, cmd).await
}

pub async fn set_doze_whitelist(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
    add: bool,
) -> Result<CommandResult, String> {
    let pkg = validate_package_name(package_name)?;
    let prefix = if add { "+" } else { "-" };
    let cmd = format!("dumpsys deviceidle whitelist {prefix}{pkg}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn get_standby_bucket(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<String, String> {
    let pkg = validate_package_name(package_name)?;
    let cmd = format!("am get-standby-bucket {pkg}");
    let res = run_adb_shell(adb_bin, serial, &cmd).await?;
    if !res.success {
        return Err(res.message);
    }
    Ok(parse_standby_bucket(&res.stdout))
}

pub async fn set_standby_bucket(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
    bucket: &str,
) -> Result<CommandResult, String> {
    let pkg = validate_package_name(package_name)?;
    let normalized = bucket.trim().to_ascii_lowercase();
    if !VALID_STANDBY_BUCKETS.contains(&normalized.as_str()) {
        return Err(format!(
            "Invalid standby bucket '{bucket}'. Expected one of: {}",
            VALID_STANDBY_BUCKETS.join(", ")
        ));
    }
    let cmd = format!("am set-standby-bucket {pkg} {normalized}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn get_dev_options(adb_bin: &str, serial: &str) -> Result<DevOptionsState, String> {
    let (
        win_raw,
        trans_raw,
        anim_raw,
        dark_res,
        font_raw,
        touches_raw,
        pointer_raw,
        awake_raw,
    ) = tokio::join!(
        run_setting_get(adb_bin, serial, "global", "window_animation_scale"),
        run_setting_get(adb_bin, serial, "global", "transition_animation_scale"),
        run_setting_get(adb_bin, serial, "global", "animator_duration_scale"),
        run_adb_shell(adb_bin, serial, "cmd uimode night"),
        run_setting_get(adb_bin, serial, "system", "font_scale"),
        run_setting_get(adb_bin, serial, "system", "show_touches"),
        run_setting_get(adb_bin, serial, "system", "pointer_location"),
        run_setting_get(adb_bin, serial, "global", "stay_on_while_plugged_in"),
    );

    let dark_mode = match dark_res {
        Ok(res) if res.success => parse_dark_mode(&res.stdout),
        _ => "unknown".to_string(),
    };

    Ok(DevOptionsState {
        window_animation_scale: parse_opt_f64(&win_raw),
        transition_animation_scale: parse_opt_f64(&trans_raw),
        animator_duration_scale: parse_opt_f64(&anim_raw),
        dark_mode,
        font_scale: parse_opt_f64(&font_raw),
        show_touches: parse_bool_nonzero(&touches_raw),
        pointer_location: parse_bool_nonzero(&pointer_raw),
        stay_awake: parse_bool_nonzero(&awake_raw),
    })
}

pub async fn set_animation_scales(
    adb_bin: &str,
    serial: &str,
    scale: f64,
) -> Result<CommandResult, String> {
    let clamped = scale.clamp(0.0, 10.0);
    let val = format_scale(clamped);
    let keys = [
        "window_animation_scale",
        "transition_animation_scale",
        "animator_duration_scale",
    ];

    let mut stdouts = Vec::new();
    let mut stderrs = Vec::new();
    for key in keys {
        let cmd = format!("settings put global {key} {val}");
        let res = run_adb_shell(adb_bin, serial, &cmd).await?;
        if !res.stdout.is_empty() {
            stdouts.push(res.stdout);
        }
        if !res.stderr.is_empty() {
            stderrs.push(res.stderr);
        }
        if !res.success {
            return Ok(CommandResult {
                success: false,
                message: res.message,
                stdout: stdouts.join("\n"),
                stderr: stderrs.join("\n"),
            });
        }
    }

    Ok(CommandResult {
        success: true,
        message: format!("Animation scales set to {val}x"),
        stdout: stdouts.join("\n"),
        stderr: stderrs.join("\n"),
    })
}

pub async fn set_dark_mode(
    adb_bin: &str,
    serial: &str,
    mode: &str,
) -> Result<CommandResult, String> {
    let normalized = mode.trim().to_ascii_lowercase();
    if !matches!(normalized.as_str(), "yes" | "no" | "auto") {
        return Err(format!(
            "Invalid dark mode '{mode}'. Expected 'yes', 'no', or 'auto'"
        ));
    }
    let cmd = format!("cmd uimode night {normalized}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn set_font_scale(
    adb_bin: &str,
    serial: &str,
    scale: f64,
) -> Result<CommandResult, String> {
    let clamped = scale.clamp(0.5, 2.0);
    let val = format_scale(clamped);
    let cmd = format!("settings put system font_scale {val}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn set_dev_toggle(
    adb_bin: &str,
    serial: &str,
    key: &str,
    enabled: bool,
) -> Result<CommandResult, String> {
    let cmd = match key.trim() {
        "show_touches" => format!(
            "settings put system show_touches {}",
            if enabled { "1" } else { "0" }
        ),
        "pointer_location" => format!(
            "settings put system pointer_location {}",
            if enabled { "1" } else { "0" }
        ),
        "stay_awake" => format!(
            "settings put global stay_on_while_plugged_in {}",
            if enabled { "7" } else { "0" }
        ),
        other => return Err(format!("Unsupported dev toggle key: {other}")),
    };
    run_adb_shell(adb_bin, serial, &cmd).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_battery_dumpsys_charging() {
        let sample = "\
Current Battery Service state:
  AC powered: false
  USB powered: true
  Wireless powered: false
  Max charging current: 500000
  status: 2
  health: 2
  present: true
  level: 78
  scale: 100
  voltage: 4120
  temperature: 315
  technology: Li-ion
";
        let parsed = parse_battery_status(sample);
        assert_eq!(parsed.level, Some(78));
        assert_eq!(parsed.scale, Some(100));
        assert_eq!(parsed.status.as_deref(), Some("Charging"));
        assert_eq!(parsed.health.as_deref(), Some("Good"));
        assert_eq!(parsed.temperature_c, Some(31.5));
        assert!(!parsed.ac_powered);
        assert!(parsed.usb_powered);
        assert!(!parsed.wireless_powered);
    }

    #[test]
    fn parses_battery_dumpsys_discharging_and_missing_fields() {
        let sample = "\
Current Battery Service state:
  AC powered: false
  USB powered: false
  status: 3
  health: 3
  level: 12
";
        let parsed = parse_battery_status(sample);
        assert_eq!(parsed.level, Some(12));
        assert_eq!(parsed.scale, None);
        assert_eq!(parsed.status.as_deref(), Some("Discharging"));
        assert_eq!(parsed.health.as_deref(), Some("Overheat"));
        assert_eq!(parsed.temperature_c, None);
        assert!(!parsed.usb_powered);
    }

    #[test]
    fn parses_doze_dumpsys_states() {
        let sample = "\
  mLightEnabled=true  mDeepEnabled=true
  mState=IDLE mLightState=ACTIVE
  mInactiveTimeout=+30m0s0ms
";
        let parsed = parse_doze_status(sample);
        assert_eq!(parsed.deep_state, "IDLE");
        assert_eq!(parsed.light_state, "ACTIVE");
    }

    #[test]
    fn parses_doze_dumpsys_unknown_fallback() {
        let parsed = parse_doze_status("no state info here");
        assert_eq!(parsed.deep_state, "UNKNOWN");
        assert_eq!(parsed.light_state, "UNKNOWN");
    }

    #[test]
    fn parses_standby_bucket_codes_and_names() {
        assert_eq!(parse_standby_bucket("5\n"), "exempted");
        assert_eq!(parse_standby_bucket("10"), "active");
        assert_eq!(parse_standby_bucket("20"), "working_set");
        assert_eq!(parse_standby_bucket("30"), "frequent");
        assert_eq!(parse_standby_bucket("40"), "rare");
        assert_eq!(parse_standby_bucket("45"), "restricted");
        assert_eq!(parse_standby_bucket("50"), "never");
        assert_eq!(parse_standby_bucket("WORKING_SET\n"), "working_set");
        assert_eq!(parse_standby_bucket(""), "unknown");
    }

    #[test]
    fn parses_dark_mode_output() {
        assert_eq!(parse_dark_mode("Night mode: yes"), "yes");
        assert_eq!(parse_dark_mode("Night mode: no"), "no");
        assert_eq!(parse_dark_mode("Night mode: auto (schedule)"), "auto");
        assert_eq!(parse_dark_mode("something else"), "unknown");
    }

    #[test]
    fn validates_package_names() {
        assert_eq!(
            validate_package_name("com.example.app_1").unwrap(),
            "com.example.app_1"
        );
        assert!(validate_package_name("").is_err());
        assert!(validate_package_name("com.example; rm -rf /").is_err());
    }
}
