use crate::macro_engine::parser;
use crate::models::{ActiveRecorder, AppState, MacroScript};
use chrono::{Local, Utc};
use once_cell::sync::Lazy;
use regex::Regex;
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::{watch, Mutex};
use uuid::Uuid;

static WM_SIZE_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(\d+)x(\d+)").unwrap());

fn parse_wm_size(output: &str) -> (i32, i32) {
    let mut physical: Option<(i32, i32)> = None;
    let mut override_size: Option<(i32, i32)> = None;

    for line in output.lines() {
        let lower = line.to_ascii_lowercase();
        if let Some(caps) = WM_SIZE_RE.captures(line) {
            if let (Ok(w), Ok(h)) = (caps[1].parse::<i32>(), caps[2].parse::<i32>()) {
                if w > 0 && h > 0 {
                    if lower.contains("override") {
                        override_size = Some((w, h));
                    } else if lower.contains("physical") {
                        physical = Some((w, h));
                    } else if physical.is_none() {
                        physical = Some((w, h));
                    }
                }
            }
        }
    }

    override_size.or(physical).unwrap_or((1080, 1920))
}

async fn fetch_screen_size(adb_bin: &str, serial: &str) -> (i32, i32) {
    let output = Command::new(adb_bin)
        .args(["-s", serial, "shell", "wm", "size"])
        .output()
        .await;

    match output {
        Ok(out) if out.status.success() => {
            let stdout = String::from_utf8_lossy(&out.stdout);
            parse_wm_size(&stdout)
        }
        _ => (1080, 1920),
    }
}

/// Starts recording raw `getevent -lt` input events from the specified device.
pub async fn start_recording(
    state: &AppState,
    adb_bin: &str,
    serial: &str,
) -> Result<(), String> {
    {
        let guard = state.macro_recorder.lock().await;
        if guard.is_some() {
            return Err("A macro recording is already in progress.".to_string());
        }
    }

    let (screen_width, screen_height) = fetch_screen_size(adb_bin, serial).await;

    let mut child = Command::new(adb_bin)
        .args(["-s", serial, "shell", "getevent", "-lt"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| format!("Failed to spawn getevent recorder: {e}"))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to capture getevent stdout".to_string())?;

    let (stop_tx, mut stop_rx) = watch::channel(false);
    let raw_output = Arc::new(Mutex::new(Vec::<String>::new()));
    let buffer_clone = Arc::clone(&raw_output);

    tokio::spawn(async move {
        let mut lines = BufReader::new(stdout).lines();
        loop {
            tokio::select! {
                _ = stop_rx.changed() => {
                    if *stop_rx.borrow() {
                        let _ = child.kill().await;
                        break;
                    }
                }
                line_res = lines.next_line() => {
                    match line_res {
                        Ok(Some(line)) => {
                            buffer_clone.lock().await.push(line);
                        }
                        Ok(None) | Err(_) => {
                            break;
                        }
                    }
                }
            }
        }
    });

    *state.macro_recorder.lock().await = Some(ActiveRecorder {
        serial: serial.to_string(),
        stop_tx,
        screen_width,
        screen_height,
        raw_output,
    });

    Ok(())
}

/// Stops the active recording, queries `getevent -p` for touchscreen axis bounds,
/// and parses the captured log into a `MacroScript`.
pub async fn stop_recording(
    state: &AppState,
    adb_bin: &str,
    name: Option<String>,
) -> Result<MacroScript, String> {
    let recorder = state
        .macro_recorder
        .lock()
        .await
        .take()
        .ok_or_else(|| "No active macro recording to stop.".to_string())?;

    let _ = recorder.stop_tx.send(true);
    tokio::time::sleep(Duration::from_millis(120)).await;

    let (max_x, max_y) = match Command::new(adb_bin)
        .args(["-s", &recorder.serial, "shell", "getevent", "-p"])
        .output()
        .await
    {
        Ok(out) if out.status.success() => {
            let stdout = String::from_utf8_lossy(&out.stdout);
            parser::parse_touch_bounds(&stdout)
                .map(|b| (b.max_x, b.max_y))
                .unwrap_or((recorder.screen_width, recorder.screen_height))
        }
        _ => (recorder.screen_width, recorder.screen_height),
    };

    let raw_log = recorder.raw_output.lock().await.join("\n");
    let actions = parser::parse_getevent_log(
        &raw_log,
        recorder.screen_width,
        recorder.screen_height,
        max_x,
        max_y,
    );

    let script_name = name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| format!("Macro {}", Local::now().format("%Y-%m-%d %H:%M:%S")));

    Ok(MacroScript {
        id: Uuid::new_v4().to_string(),
        name: script_name,
        description: None,
        screen_width: Some(recorder.screen_width),
        screen_height: Some(recorder.screen_height),
        created_at: Utc::now().to_rfc3339(),
        actions,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_wm_size_prefers_override() {
        let out = "Physical size: 1080x2400\nOverride size: 720x1600\n";
        assert_eq!(parse_wm_size(out), (720, 1600));
    }

    #[test]
    fn test_parse_wm_size_physical_and_fallback() {
        assert_eq!(parse_wm_size("Physical size: 1440x3200\n"), (1440, 3200));
        assert_eq!(parse_wm_size("unexpected output"), (1080, 1920));
    }
}
