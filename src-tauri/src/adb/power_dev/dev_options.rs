use serde::{Deserialize, Serialize};

use crate::adb::client::run_adb_shell;
use crate::models::CommandResult;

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
    fn parses_dark_mode_output() {
        assert_eq!(parse_dark_mode("Night mode: yes"), "yes");
        assert_eq!(parse_dark_mode("Night mode: no"), "no");
        assert_eq!(parse_dark_mode("Night mode: auto (schedule)"), "auto");
        assert_eq!(parse_dark_mode("something else"), "unknown");
    }
}
