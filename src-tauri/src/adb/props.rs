use crate::adb::client::{run_adb, run_adb_bytes, run_adb_shell};
use crate::adb::devices::{parse_wm_density, parse_wm_size};
use crate::models::{CommandResult, DisplayInfo};
use chrono::Local;
use std::path::PathBuf;

pub async fn get_display_info(adb_bin: &str, serial: &str) -> Result<DisplayInfo, String> {
    let (size_res, density_res) = tokio::join!(
        run_adb_shell(adb_bin, serial, "wm size"),
        run_adb_shell(adb_bin, serial, "wm density"),
    );

    let (physical_size, override_size) = size_res
        .ok()
        .filter(|r| r.success)
        .map(|r| parse_wm_size(&r.stdout))
        .unwrap_or((None, None));

    let (physical_density, override_density) = density_res
        .ok()
        .filter(|r| r.success)
        .map(|r| parse_wm_density(&r.stdout))
        .unwrap_or((None, None));

    Ok(DisplayInfo {
        physical_size,
        override_size,
        physical_density,
        override_density,
    })
}

pub async fn set_resolution(
    adb_bin: &str,
    serial: &str,
    size: &str,
) -> Result<CommandResult, String> {
    let trimmed = size.trim();
    let cmd = if trimmed.eq_ignore_ascii_case("reset") {
        "wm size reset".to_string()
    } else {
        format!("wm size {trimmed}")
    };
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn set_density(
    adb_bin: &str,
    serial: &str,
    density: Option<i32>,
) -> Result<CommandResult, String> {
    let cmd = match density {
        Some(d) => format!("wm density {d}"),
        None => "wm density reset".to_string(),
    };
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn send_keyevent(
    adb_bin: &str,
    serial: &str,
    keycode: i32,
) -> Result<CommandResult, String> {
    let cmd = format!("input keyevent {keycode}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

fn default_media_path(prefix: &str, ext: &str) -> Result<PathBuf, String> {
    let base_dir = dirs::picture_dir()
        .or_else(dirs::home_dir)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("DroidDeck");

    std::fs::create_dir_all(&base_dir)
        .map_err(|e| format!("Failed to create output directory {}: {e}", base_dir.display()))?;

    let ts = Local::now().format("%Y%m%d_%H%M%S");
    Ok(base_dir.join(format!("{prefix}_{ts}.{ext}")))
}

pub async fn take_screenshot(
    adb_bin: &str,
    serial: &str,
    save_path: Option<&str>,
) -> Result<String, String> {
    let target = match save_path {
        Some(p) if !p.trim().is_empty() => {
            let path = PathBuf::from(p.trim());
            if let Some(parent) = path.parent() {
                if !parent.as_os_str().is_empty() {
                    std::fs::create_dir_all(parent)
                        .map_err(|e| format!("Failed to create directory: {e}"))?;
                }
            }
            path
        }
        _ => default_media_path("screenshot", "png")?,
    };

    let png_bytes = run_adb_bytes(adb_bin, &["-s", serial, "exec-out", "screencap", "-p"]).await?;
    if png_bytes.is_empty() {
        return Err("Screenshot capture returned empty data".to_string());
    }

    tokio::fs::write(&target, png_bytes)
        .await
        .map_err(|e| format!("Failed to write screenshot to {}: {e}", target.display()))?;

    Ok(target.to_string_lossy().to_string())
}

pub async fn record_screen_clip(
    adb_bin: &str,
    serial: &str,
    duration_secs: u32,
    save_path: Option<&str>,
) -> Result<String, String> {
    let secs = duration_secs.clamp(1, 180);
    let ts = Local::now().format("%Y%m%d_%H%M%S");
    let remote_path = format!("/sdcard/droiddeck_clip_{ts}.mp4");

    let target = match save_path {
        Some(p) if !p.trim().is_empty() => {
            let path = PathBuf::from(p.trim());
            if let Some(parent) = path.parent() {
                if !parent.as_os_str().is_empty() {
                    std::fs::create_dir_all(parent)
                        .map_err(|e| format!("Failed to create directory: {e}"))?;
                }
            }
            path
        }
        _ => default_media_path("recording", "mp4")?,
    };

    let record_cmd = format!("screenrecord --time-limit {secs} {remote_path}");
    let rec_res = run_adb_shell(adb_bin, serial, &record_cmd).await?;
    if !rec_res.success {
        let _ = run_adb_shell(adb_bin, serial, &format!("rm -f {remote_path}")).await;
        return Err(format!("Screen recording failed: {}", rec_res.message));
    }

    let local_str = target.to_string_lossy().to_string();
    let pull_res = run_adb(adb_bin, &["-s", serial, "pull", &remote_path, &local_str]).await;

    // Always clean up remote temp file
    let _ = run_adb_shell(adb_bin, serial, &format!("rm -f {remote_path}")).await;

    let pull_res = pull_res?;
    if !pull_res.success {
        return Err(format!("Failed to pull recording: {}", pull_res.message));
    }

    Ok(local_str)
}
