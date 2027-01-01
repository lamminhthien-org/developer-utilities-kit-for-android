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
}
