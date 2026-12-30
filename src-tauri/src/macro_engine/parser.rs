use crate::models::{MacroAction, TouchAxisBounds};
use once_cell::sync::Lazy;
use regex::Regex;

const TAP_DISTANCE_THRESHOLD_PX: f64 = 25.0;
const MAX_DELAY_MS: u64 = 60_000;

static DEVICE_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"add device \d+:\s*(/dev/input/event\d+)").unwrap());
static MAX_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\bmax\s+(\d+)").unwrap());
static GETEVENT_LINE_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"^\[\s*(\d+\.\d+)\]\s+\S+\s+(\S+)\s+(\S+)\s+(\S+)").unwrap());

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

/// Safely parses a `getevent` numeric value supporting both hexadecimal
/// (standard 8-digit zero-padded, `0x`-prefixed, or hex containing `a-f`)
/// and decimal representations.
fn parse_event_value(raw: &str) -> Option<u32> {
    let s = raw.trim();
    if s.is_empty() {
        return None;
    }
    if let Some(hex) = s.strip_prefix("0x").or_else(|| s.strip_prefix("0X")) {
        return u32::from_str_radix(hex, 16).ok();
    }
    let has_hex_letter = s
        .chars()
        .any(|c| matches!(c, 'a'..='f' | 'A'..='F'));
    if has_hex_letter || s.len() == 8 {
        return u32::from_str_radix(s, 16).ok();
    }
    s.parse::<u32>().ok()
}

struct ActiveGesture {
    start_time: f64,
    start_x: Option<i32>,
    start_y: Option<i32>,
    cur_x: Option<i32>,
    cur_y: Option<i32>,
}

fn finalize_gesture(
    gesture: ActiveGesture,
    end_time: f64,
    last_end_time: &mut Option<f64>,
    screen_width: i32,
    screen_height: i32,
    max_x: i32,
    max_y: i32,
    actions: &mut Vec<MacroAction>,
) {
    let (raw_x1, raw_y1) = match (gesture.start_x.or(gesture.cur_x), gesture.start_y.or(gesture.cur_y)) {
        (Some(x), Some(y)) => (x, y),
        _ => return,
    };
    let raw_x2 = gesture.cur_x.unwrap_or(raw_x1);
    let raw_y2 = gesture.cur_y.unwrap_or(raw_y1);

    let x1 = map_raw_to_screen(raw_x1, max_x, screen_width);
    let y1 = map_raw_to_screen(raw_y1, max_y, screen_height);
    let x2 = map_raw_to_screen(raw_x2, max_x, screen_width);
    let y2 = map_raw_to_screen(raw_y2, max_y, screen_height);

    let delay_ms = last_end_time
        .map(|prev| {
            let delta = (gesture.start_time - prev).max(0.0);
            (delta * 1000.0).round() as u64
        })
        .unwrap_or(0)
        .min(MAX_DELAY_MS);

    let dx = (x2 - x1) as f64;
    let dy = (y2 - y1) as f64;
    let distance = (dx * dx + dy * dy).sqrt();
    let duration_ms = ((end_time - gesture.start_time).max(0.0) * 1000.0).round() as u64;

    if distance < TAP_DISTANCE_THRESHOLD_PX {
        actions.push(MacroAction::Tap {
            x: x1,
            y: y1,
            delay_ms,
        });
    } else {
        actions.push(MacroAction::Swipe {
            x1,
            y1,
            x2,
            y2,
            duration_ms: duration_ms.max(50),
            delay_ms,
        });
    }

    *last_end_time = Some(end_time);
}

/// Parses `adb shell getevent -lt` output into a sequence of `MacroAction` items.
pub fn parse_getevent_log(
    raw_log: &str,
    screen_width: i32,
    screen_height: i32,
    max_x: i32,
    max_y: i32,
) -> Vec<MacroAction> {
    let mut actions = Vec::new();
    let mut active: Option<ActiveGesture> = None;
    let mut last_end_time: Option<f64> = None;
    let mut last_ts: f64 = 0.0;

    for line in raw_log.lines() {
        let Some(caps) = GETEVENT_LINE_RE.captures(line.trim()) else {
            continue;
        };

        let Ok(ts) = caps[1].parse::<f64>() else {
            continue;
        };
        last_ts = ts;

        let ev_type = &caps[2];
        let code = &caps[3];
        let val_str = &caps[4];

        match (ev_type, code) {
            ("EV_ABS", "ABS_MT_TRACKING_ID") | ("EV_ABS", "0039") => {
                if let Some(val) = parse_event_value(val_str) {
                    if val == u32::MAX {
                        if let Some(gesture) = active.take() {
                            finalize_gesture(
                                gesture,
                                ts,
                                &mut last_end_time,
                                screen_width,
                                screen_height,
                                max_x,
                                max_y,
                                &mut actions,
                            );
                        }
                    } else if active.is_none() {
                        active = Some(ActiveGesture {
                            start_time: ts,
                            start_x: None,
                            start_y: None,
                            cur_x: None,
                            cur_y: None,
                        });
                    }
                }
            }
            ("EV_KEY", "BTN_TOUCH") | ("EV_KEY", "014a") => {
                let upper = val_str.to_ascii_uppercase();
                if upper == "DOWN" || upper == "00000001" || upper == "1" {
                    if active.is_none() {
                        active = Some(ActiveGesture {
                            start_time: ts,
                            start_x: None,
                            start_y: None,
                            cur_x: None,
                            cur_y: None,
                        });
                    }
                } else if upper == "UP" || upper == "00000000" || upper == "0" {
                    if let Some(gesture) = active.take() {
                        finalize_gesture(
                            gesture,
                            ts,
                            &mut last_end_time,
                            screen_width,
                            screen_height,
                            max_x,
                            max_y,
                            &mut actions,
                        );
                    }
                }
            }
            ("EV_ABS", "ABS_MT_POSITION_X") | ("EV_ABS", "0035") => {
                if let Some(val) = parse_event_value(val_str) {
                    let g = active.get_or_insert(ActiveGesture {
                        start_time: ts,
                        start_x: None,
                        start_y: None,
                        cur_x: None,
                        cur_y: None,
                    });
                    let iv = val as i32;
                    if g.start_x.is_none() {
                        g.start_x = Some(iv);
                    }
                    g.cur_x = Some(iv);
                }
            }
            ("EV_ABS", "ABS_MT_POSITION_Y") | ("EV_ABS", "0036") => {
                if let Some(val) = parse_event_value(val_str) {
                    let g = active.get_or_insert(ActiveGesture {
                        start_time: ts,
                        start_x: None,
                        start_y: None,
                        cur_x: None,
                        cur_y: None,
                    });
                    let iv = val as i32;
                    if g.start_y.is_none() {
                        g.start_y = Some(iv);
                    }
                    g.cur_y = Some(iv);
                }
            }
            _ => {}
        }
    }

    // Flush any unterminated gesture if coordinates were captured.
    if let Some(gesture) = active.take() {
        finalize_gesture(
            gesture,
            last_ts,
            &mut last_end_time,
            screen_width,
            screen_height,
            max_x,
            max_y,
            &mut actions,
        );
    }

    actions
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_touch_bounds() {
        let output = "\
add device 1: /dev/input/event0
  name:     \"pwrkey\"
  events:
    KEY (0001): 0074
add device 4: /dev/input/event5
  name:     \"fts_ts\"
  events:
    ABS (0003): 002f  : value 0, min 0, max 9, fuzz 0, flat 0, resolution 0
                0035  : value 0, min 0, max 1079, fuzz 0, flat 0, resolution 0
                0036  : value 0, min 0, max 2399, fuzz 0, flat 0, resolution 0
                0039  : value 0, min 0, max 65535, fuzz 0, flat 0, resolution 0
";
        let bounds = parse_touch_bounds(output).expect("Should find touch bounds");
        assert_eq!(bounds.device_path, "/dev/input/event5");
        assert_eq!(bounds.max_x, 1079);
        assert_eq!(bounds.max_y, 2399);
    }

    #[test]
    fn test_parse_touch_bounds_none_when_missing() {
        let output = "\
add device 1: /dev/input/event0
  name: \"gpio-keys\"
";
        assert!(parse_touch_bounds(output).is_none());
    }

    #[test]
    fn test_map_raw_to_screen() {
        assert_eq!(map_raw_to_screen(0, 1080, 1080), 0);
        assert_eq!(map_raw_to_screen(540, 1080, 1080), 540);
        assert_eq!(map_raw_to_screen(1080, 1080, 1080), 1080);
        assert_eq!(map_raw_to_screen(500, 1000, 2000), 1000);
        assert_eq!(map_raw_to_screen(-10, 1000, 1080), 0);
        assert_eq!(map_raw_to_screen(1500, 1000, 1080), 1080);
        assert_eq!(map_raw_to_screen(500, 0, 1080), 0);
    }

    #[test]
    fn test_parse_getevent_tap() {
        let log = "\
[   100.100000] /dev/input/event5: EV_ABS       ABS_MT_TRACKING_ID   0000002a
[   100.100000] /dev/input/event5: EV_ABS       ABS_MT_POSITION_X    0000021c
[   100.100000] /dev/input/event5: EV_ABS       ABS_MT_POSITION_Y    000003c0
[   100.100000] /dev/input/event5: EV_KEY       BTN_TOUCH            DOWN
[   100.100000] /dev/input/event5: EV_SYN       SYN_REPORT           00000000
[   100.180000] /dev/input/event5: EV_ABS       ABS_MT_TRACKING_ID   ffffffff
[   100.180000] /dev/input/event5: EV_KEY       BTN_TOUCH            UP
[   100.180000] /dev/input/event5: EV_SYN       SYN_REPORT           00000000
";
        let actions = parse_getevent_log(log, 1080, 1920, 1080, 1920);
        assert_eq!(actions.len(), 1);
        match &actions[0] {
            MacroAction::Tap { x, y, delay_ms } => {
                assert_eq!(*x, 540);
                assert_eq!(*y, 960);
                assert_eq!(*delay_ms, 0);
            }
            other => panic!("Expected Tap, got {other:?}"),
        }
    }

    #[test]
    fn test_parse_getevent_swipe_and_delay() {
        let log = "\
[   100.000000] /dev/input/event5: EV_ABS       ABS_MT_TRACKING_ID   00000001
[   100.000000] /dev/input/event5: EV_ABS       ABS_MT_POSITION_X    00000064
[   100.000000] /dev/input/event5: EV_ABS       ABS_MT_POSITION_Y    000000c8
[   100.100000] /dev/input/event5: EV_ABS       ABS_MT_TRACKING_ID   ffffffff
[   100.600000] /dev/input/event5: EV_ABS       ABS_MT_TRACKING_ID   00000002
[   100.600000] /dev/input/event5: EV_ABS       ABS_MT_POSITION_X    000001f4
[   100.600000] /dev/input/event5: EV_ABS       ABS_MT_POSITION_Y    000005dc
[   100.750000] /dev/input/event5: EV_ABS       ABS_MT_POSITION_Y    00000190
[   100.900000] /dev/input/event5: EV_ABS       ABS_MT_TRACKING_ID   ffffffff
";
        let actions = parse_getevent_log(log, 1080, 1920, 1080, 1920);
        assert_eq!(actions.len(), 2);

        match &actions[0] {
            MacroAction::Tap { x, y, delay_ms } => {
                assert_eq!(*x, 100);
                assert_eq!(*y, 200);
                assert_eq!(*delay_ms, 0);
            }
            other => panic!("Expected Tap, got {other:?}"),
        }

        match &actions[1] {
            MacroAction::Swipe {
                x1,
                y1,
                x2,
                y2,
                duration_ms,
                delay_ms,
            } => {
                assert_eq!(*x1, 500);
                assert_eq!(*y1, 1500);
                assert_eq!(*x2, 500);
                assert_eq!(*y2, 400);
                assert_eq!(*duration_ms, 300);
                assert_eq!(*delay_ms, 500);
            }
            other => panic!("Expected Swipe, got {other:?}"),
        }
    }

    #[test]
    fn test_parse_event_value_hex_and_decimal() {
        assert_eq!(parse_event_value("00000438"), Some(1080));
        assert_eq!(parse_event_value("ffffffff"), Some(u32::MAX));
        assert_eq!(parse_event_value("0x1a"), Some(26));
        assert_eq!(parse_event_value("540"), Some(540));
        assert_eq!(parse_event_value("1f4"), Some(500));
    }
}
