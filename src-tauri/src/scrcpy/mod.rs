use crate::env_check;
use crate::models::{AppState, ScrcpyConfig, ScrcpySession};
use chrono::Utc;
use std::process::Stdio;
use tokio::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Retrieves the cached `scrcpy` binary path or resolves it via `env_check`.
pub async fn get_scrcpy_path(state: &AppState) -> Result<String, String> {
    {
        let guard = state.scrcpy_path.lock().await;
        if let Some(ref cached) = *guard {
            return Ok(cached.clone());
        }
    }

    let resolved = env_check::resolve_binary("scrcpy")
        .ok_or_else(|| "scrcpy binary not found. Please install scrcpy.".to_string())?;

    *state.scrcpy_path.lock().await = Some(resolved.clone());
    Ok(resolved)
}

/// Maps a `ScrcpyConfig` into CLI flags for the `scrcpy` executable.
pub fn build_args(config: &ScrcpyConfig) -> Vec<String> {
    let mut args = vec!["--serial".to_string(), config.serial.clone()];

    if let Some(max_size) = config.max_size {
        args.push("--max-size".to_string());
        args.push(max_size.to_string());
    }
    if let Some(max_fps) = config.max_fps {
        args.push("--max-fps".to_string());
        args.push(max_fps.to_string());
    }
    if let Some(ref bitrate) = config.video_bit_rate {
        let trimmed = bitrate.trim();
        if !trimmed.is_empty() {
            args.push("--video-bit-rate".to_string());
            args.push(trimmed.to_string());
        }
    }
    if config.no_audio {
        args.push("--no-audio".to_string());
    }
    if config.always_on_top {
        args.push("--always-on-top".to_string());
    }
    if config.turn_screen_off {
        args.push("--turn-screen-off".to_string());
    }
    if config.stay_awake {
        args.push("--stay-awake".to_string());
    }
    if config.show_touches {
        args.push("--show-touches".to_string());
    }
    if config.borderless {
        args.push("--window-borderless".to_string());
    }
    if let Some(ref record_path) = config.record_path {
        let trimmed = record_path.trim();
        if !trimmed.is_empty() {
            args.push("--record".to_string());
            args.push(trimmed.to_string());
        }
    }
    if let Some(ref title) = config.window_title {
        let trimmed = title.trim();
        if !trimmed.is_empty() {
            args.push("--window-title".to_string());
            args.push(trimmed.to_string());
        }
    }

    args
}

/// Spawns a detached scrcpy process and tracks its PID in `AppState`.
pub async fn launch(
    state: &AppState,
    scrcpy_bin: &str,
    config: &ScrcpyConfig,
) -> Result<ScrcpySession, String> {
    let args = build_args(config);
    let mut cmd = Command::new(scrcpy_bin);
    cmd.args(&args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed to launch scrcpy ({scrcpy_bin}): {e}"))?;

    let pid = child
        .id()
        .ok_or_else(|| "Failed to retrieve scrcpy process ID".to_string())?;

    let session = ScrcpySession {
        serial: config.serial.clone(),
        pid,
        args,
        started_at: Utc::now().to_rfc3339(),
    };

    state
        .scrcpy_pids
        .lock()
        .await
        .insert(config.serial.clone(), session.clone());

    // Detach the child monitor so the map cleans up when the window closes naturally.
    let pids_map = state.scrcpy_pids.clone();
    let serial = config.serial.clone();
    tokio::spawn(async move {
        let mut child = child;
        let _ = child.wait().await;
        let mut guard = pids_map.lock().await;
        if guard.get(&serial).map(|s| s.pid) == Some(pid) {
            guard.remove(&serial);
        }
    });

    Ok(session)
}

/// Stops a tracked scrcpy session by serial.
pub async fn stop(state: &AppState, serial: &str) -> Result<bool, String> {
    let session = state.scrcpy_pids.lock().await.remove(serial);
    let Some(session) = session else {
        return Ok(false);
    };

    let pid_str = session.pid.to_string();

    #[cfg(target_os = "windows")]
    let status = Command::new("taskkill")
        .args(["/PID", &pid_str, "/T", "/F"])
        .creation_flags(CREATE_NO_WINDOW)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await;

    #[cfg(not(target_os = "windows"))]
    let status = Command::new("kill")
        .args(["-TERM", &pid_str])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await;

    match status {
        Ok(s) => Ok(s.success()),
        Err(e) => Err(format!("Failed to terminate scrcpy PID {pid_str}: {e}")),
    }
}

/// Returns all currently tracked scrcpy sessions.
pub async fn list_sessions(state: &AppState) -> Vec<ScrcpySession> {
    state.scrcpy_pids.lock().await.values().cloned().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_args_full() {
        let config = ScrcpyConfig {
            serial: "emulator-5554".to_string(),
            max_size: Some(1280),
            max_fps: Some(60),
            video_bit_rate: Some("8M".to_string()),
            no_audio: true,
            always_on_top: true,
            turn_screen_off: true,
            stay_awake: true,
            show_touches: true,
            borderless: true,
            record_path: Some("/tmp/demo.mp4".to_string()),
            window_title: Some("Pixel 8".to_string()),
        };

        let args = build_args(&config);
        assert_eq!(
            args,
            vec![
                "--serial",
                "emulator-5554",
                "--max-size",
                "1280",
                "--max-fps",
                "60",
                "--video-bit-rate",
                "8M",
                "--no-audio",
                "--always-on-top",
                "--turn-screen-off",
                "--stay-awake",
                "--show-touches",
                "--window-borderless",
                "--record",
                "/tmp/demo.mp4",
                "--window-title",
                "Pixel 8",
            ]
        );
    }

    #[test]
    fn test_build_args_minimal() {
        let config = ScrcpyConfig {
            serial: "ABC123".to_string(),
            max_size: None,
            max_fps: None,
            video_bit_rate: None,
            no_audio: false,
            always_on_top: false,
            turn_screen_off: false,
            stay_awake: false,
            show_touches: false,
            borderless: false,
            record_path: Some("   ".to_string()),
            window_title: Some("".to_string()),
        };

        assert_eq!(build_args(&config), vec!["--serial", "ABC123"]);
    }
}
