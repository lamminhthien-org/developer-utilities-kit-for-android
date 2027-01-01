use crate::models::TouchAxisBounds;
use once_cell::sync::Lazy;
use regex::Regex;

static DEVICE_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"add device \d+:\s*(/dev/input/event\d+)").unwrap());
static MAX_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\bmax\s+(\d+)").unwrap());

/// Parses `adb shell getevent -p` output to locate the touchscreen input device
/// and extract the maximum raw coordinate bounds for ABS_MT_POSITION_X (0035)
/// and ABS_MT_POSITION_Y (0036).
pub fn parse_touch_bounds(getevent_p_output: &str) -> Option<TouchAxisBounds> {
    let mut current_device: Option<String> = None;
    let mut max_x: Option<i32> = None;
    let mut max_y: Option<i32> = None;

    for line in getevent_p_output.lines() {
        if let Some(caps) = DEVICE_RE.captures(line) {
            if let (Some(dev), Some(mx), Some(my)) = (current_device.take(), max_x, max_y) {
                if mx > 0 && my > 0 {
                    return Some(TouchAxisBounds {
                        device_path: dev,
                        max_x: mx,
                        max_y: my,
                    });
                }
            }
            current_device = Some(caps[1].to_string());
            max_x = None;
            max_y = None;
            continue;
        }

        if current_device.is_none() {
            continue;
        }

        let trimmed = line.trim();
        let is_x = trimmed.starts_with("0035") || trimmed.contains("ABS_MT_POSITION_X");
        let is_y = trimmed.starts_with("0036") || trimmed.contains("ABS_MT_POSITION_Y");

        if is_x {
            if let Some(caps) = MAX_RE.captures(trimmed) {
                if let Ok(val) = caps[1].parse::<i32>() {
                    max_x = Some(val);
                }
            }
        } else if is_y {
            if let Some(caps) = MAX_RE.captures(trimmed) {
                if let Ok(val) = caps[1].parse::<i32>() {
                    max_y = Some(val);
                }
            }
        }
    }

    if let (Some(dev), Some(mx), Some(my)) = (current_device, max_x, max_y) {
        if mx > 0 && my > 0 {
            return Some(TouchAxisBounds {
                device_path: dev,
                max_x: mx,
                max_y: my,
            });
        }
    }

    None
}

/// Clamps a raw touch coordinate to `[0, max_raw]` and scales it proportionally
/// to a screen pixel dimension `[0, screen_dim]`.
pub fn map_raw_to_screen(raw: i32, max_raw: i32, screen_dim: i32) -> i32 {
    if max_raw <= 0 || screen_dim <= 0 {
        return 0;
    }
    let clamped = raw.clamp(0, max_raw);
    let scaled = ((clamped as f64 / max_raw as f64) * screen_dim as f64).round() as i32;
    scaled.clamp(0, screen_dim)
}
