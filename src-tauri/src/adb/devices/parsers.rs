use once_cell::sync::Lazy;
use regex::Regex;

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
}
