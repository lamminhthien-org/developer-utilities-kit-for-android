use crate::adb::client::{run_adb, run_adb_bytes, run_adb_shell};
use crate::adb::devices::{parse_wm_density, parse_wm_size};
use crate::models::{CommandResult, DisplayInfo, ScreenPreview};
use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};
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
        .join("DeveloperUtilitiesKit");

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

/// Parses width and height from a PNG byte slice's IHDR chunk.
pub fn parse_png_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    const PNG_SIG: &[u8; 8] = b"\x89PNG\r\n\x1a\n";
    if bytes.len() < 24 || &bytes[0..8] != PNG_SIG || &bytes[12..16] != b"IHDR" {
        return None;
    }
    let width = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]) as i32;
    let height = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]) as i32;
    if width > 0 && height > 0 {
        Some((width, height))
    } else {
        None
    }
}

/// Captures a live PNG screenshot from the device and returns it as a base64
/// data URL together with its exact pixel dimensions.
pub async fn capture_screen_preview(
    adb_bin: &str,
    serial: &str,
) -> Result<ScreenPreview, String> {
    let png_bytes = run_adb_bytes(adb_bin, &["-s", serial, "exec-out", "screencap", "-p"]).await?;
    if png_bytes.is_empty() {
        return Err("Screenshot capture returned empty data".to_string());
    }

    let (width, height) = if let Some(dims) = parse_png_dimensions(&png_bytes) {
        dims
    } else {
        let info = get_display_info(adb_bin, serial).await.ok();
        let size_str = info
            .as_ref()
            .and_then(|d| d.override_size.as_deref().or(d.physical_size.as_deref()));
        size_str
            .and_then(|s| {
                let mut parts = s.split('x');
                let w = parts.next()?.trim().parse::<i32>().ok()?;
                let h = parts.next()?.trim().parse::<i32>().ok()?;
                Some((w, h))
            })
            .unwrap_or((1080, 2400))
    };

    let b64 = BASE64_STANDARD.encode(&png_bytes);
    Ok(ScreenPreview {
        data_url: format!("data:image/png;base64,{b64}"),
        width,
        height,
    })
}

pub async fn record_screen_clip(
    adb_bin: &str,
    serial: &str,
    duration_secs: u32,
    save_path: Option<&str>,
) -> Result<String, String> {
    let secs = duration_secs.clamp(1, 180);
    let ts = Local::now().format("%Y%m%d_%H%M%S");
    let remote_path = format!("/sdcard/duk_clip_{ts}.mp4");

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_png_dimensions_valid() {
        let mut bytes = Vec::new();
        bytes.extend_from_slice(b"\x89PNG\r\n\x1a\n");
        bytes.extend_from_slice(&13u32.to_be_bytes());
        bytes.extend_from_slice(b"IHDR");
        bytes.extend_from_slice(&1080u32.to_be_bytes());
        bytes.extend_from_slice(&2400u32.to_be_bytes());
        assert_eq!(parse_png_dimensions(&bytes), Some((1080, 2400)));
    }

    #[test]
    fn test_parse_png_dimensions_invalid() {
        assert_eq!(parse_png_dimensions(b"not a png"), None);
        assert_eq!(parse_png_dimensions(&[]), None);
    }
}
