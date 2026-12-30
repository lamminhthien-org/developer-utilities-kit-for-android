use crate::adb::client::run_adb_shell;
use crate::adb::devices::{parse_wm_density, parse_wm_size};
use crate::models::{CommandResult, CutoutOverlay, ScreenSimApplyResult, ScreenSimState};

pub const CUTOUT_PREFIX: &str = "com.android.internal.display.cutout.emulation.";

pub fn cutout_label_from_package(pkg: &str) -> String {
    let suffix = pkg.strip_prefix(CUTOUT_PREFIX).unwrap_or(pkg);
    match suffix {
        "hole" => "Punch Hole".to_string(),
        "tall" => "Tall Notch".to_string(),
        "double" => "Double Cutout".to_string(),
        "corner" => "Corner Cutout".to_string(),
        "waterfall" => "Waterfall Edge".to_string(),
        "noCutout" | "nocutout" => "No Cutout".to_string(),
        "avoidAppsInCutout" => "Avoid Apps in Cutout".to_string(),
        other => other.replace('_', " "),
    }
}

/// Parses `cmd overlay list` output and returns all display cutout emulation overlays.
pub fn parse_cutout_overlays(output: &str) -> Vec<CutoutOverlay> {
    let mut overlays = Vec::new();
    for raw_line in output.lines() {
        let line = raw_line.trim();
        if !line.contains(CUTOUT_PREFIX) {
            continue;
        }
        let (enabled, rest) = if let Some(r) = line.strip_prefix("[x]") {
            (true, r.trim())
        } else if let Some(r) = line.strip_prefix("[X]") {
            (true, r.trim())
        } else if let Some(r) = line.strip_prefix("[ ]") {
            (false, r.trim())
        } else if let Some(r) = line.strip_prefix("---") {
            (false, r.trim())
        } else {
            (false, line)
        };

        let pkg = rest.split_whitespace().next().unwrap_or("");
        if pkg.starts_with(CUTOUT_PREFIX) {
            // Avoid duplicates if the command outputs both android and global lists
            if !overlays.iter().any(|o: &CutoutOverlay| o.package_name == pkg) {
                overlays.push(CutoutOverlay {
                    package_name: pkg.to_string(),
                    enabled,
                    label: cutout_label_from_package(pkg),
                });
            }
        }
    }
    overlays
}

pub fn parse_size_pair(size: &str) -> Option<(i32, i32)> {
    let mut parts = size.trim().split(|c| c == 'x' || c == 'X');
    let w = parts.next()?.trim().parse::<i32>().ok()?;
    let h = parts.next()?.trim().parse::<i32>().ok()?;
    if w > 0 && h > 0 {
        Some((w, h))
    } else {
        None
    }
}

pub fn compute_density_bucket(density: i32) -> String {
    if density <= 120 {
        "ldpi".to_string()
    } else if density <= 160 {
        "mdpi".to_string()
    } else if density <= 240 {
        "hdpi".to_string()
    } else if density <= 320 {
        "xhdpi".to_string()
    } else if density <= 480 {
        "xxhdpi".to_string()
    } else {
        "xxxhdpi".to_string()
    }
}

pub fn compute_dp_metrics(width: i32, height: i32, density: i32) -> (String, String, i32) {
    let bucket = compute_density_bucket(density);
    let scale = density as f64 / 160.0;
    let w_dp = (width as f64 / scale).round() as i32;
    let h_dp = (height as f64 / scale).round() as i32;
    let sw_dp = w_dp.min(h_dp);
    (bucket, format!("{w_dp}×{h_dp} dp"), sw_dp)
}

fn validate_overlay_package(pkg: &str) -> Result<(), String> {
    let trimmed = pkg.trim();
    if trimmed.is_empty() {
        return Err("Overlay package name cannot be empty".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_')
    {
        return Err(format!("Invalid overlay package name: {trimmed}"));
    }
    Ok(())
}

pub async fn get_screen_sim_state(adb_bin: &str, serial: &str) -> Result<ScreenSimState, String> {
    let (size_res, density_res, overlay_res) = tokio::join!(
        run_adb_shell(adb_bin, serial, "wm size"),
        run_adb_shell(adb_bin, serial, "wm density"),
        run_adb_shell(adb_bin, serial, "cmd overlay list android"),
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

    let available_cutouts = overlay_res
        .ok()
        .map(|r| parse_cutout_overlays(&r.stdout))
        .unwrap_or_default();

    let active_cutout_overlay = available_cutouts
        .iter()
        .find(|o| o.enabled)
        .map(|o| o.package_name.clone());

    let effective_size = override_size.as_deref().or(physical_size.as_deref());
    let effective_density = override_density.or(physical_density);

    let (density_bucket, viewport_dp, smallest_width_dp) = match (effective_size, effective_density)
    {
        (Some(sz), Some(dpi)) if dpi > 0 => match parse_size_pair(sz) {
            Some((w, h)) => {
                let (b, vp, sw) = compute_dp_metrics(w, h, dpi);
                (Some(b), Some(vp), Some(sw))
            }
            None => (Some(compute_density_bucket(dpi)), None, None),
        },
        (_, Some(dpi)) if dpi > 0 => (Some(compute_density_bucket(dpi)), None, None),
        _ => (None, None, None),
    };

    Ok(ScreenSimState {
        physical_size,
        override_size,
        physical_density,
        override_density,
        active_cutout_overlay,
        available_cutouts,
        density_bucket,
        viewport_dp,
        smallest_width_dp,
    })
}

/// Disables all currently enabled display cutout emulation overlays and optionally
/// enables the requested overlay package.
pub async fn set_cutout_overlay(
    adb_bin: &str,
    serial: &str,
    overlay_package: Option<&str>,
) -> Result<CommandResult, String> {
    let target = overlay_package
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("none") && !s.eq_ignore_ascii_case("reset"));

    if let Some(pkg) = target {
        validate_overlay_package(pkg)?;
    }

    let list_res = run_adb_shell(adb_bin, serial, "cmd overlay list android").await?;
    let overlays = parse_cutout_overlays(&list_res.stdout);

    if let Some(pkg) = target {
        if !overlays.is_empty() && !overlays.iter().any(|o| o.package_name == pkg) {
            return Ok(CommandResult {
                success: false,
                message: format!(
                    "Overlay '{pkg}' is not available on this device (found {} cutout overlays).",
                    overlays.len()
                ),
                stdout: list_res.stdout,
                stderr: String::new(),
            });
        }
    }

    // Disable all other currently enabled cutout overlays first
    let mut notes = Vec::new();
    for overlay in overlays.iter().filter(|o| o.enabled) {
        if target == Some(overlay.package_name.as_str()) {
            continue;
        }
        let cmd = format!("cmd overlay disable {}", overlay.package_name);
        let res = run_adb_shell(adb_bin, serial, &cmd).await?;
        if !res.success {
            notes.push(format!("disable {}: {}", overlay.package_name, res.message));
        }
    }

    if let Some(pkg) = target {
        let cmd = format!("cmd overlay enable {pkg}");
        let res = run_adb_shell(adb_bin, serial, &cmd).await?;
        if !res.success {
            return Ok(CommandResult {
                success: false,
                message: format!("Failed to enable cutout overlay '{pkg}': {}", res.message),
                stdout: res.stdout,
                stderr: res.stderr,
            });
        }
        Ok(CommandResult {
            success: true,
            message: if notes.is_empty() {
                format!("Enabled cutout overlay: {}", cutout_label_from_package(pkg))
            } else {
                format!(
                    "Enabled cutout overlay: {} (warnings: {})",
                    cutout_label_from_package(pkg),
                    notes.join("; ")
                )
            },
            stdout: res.stdout,
            stderr: res.stderr,
        })
    } else {
        Ok(CommandResult {
            success: true,
            message: if notes.is_empty() {
                "Reset display cutout overlay to device default".to_string()
            } else {
                format!("Cutout reset warnings: {}", notes.join("; "))
            },
            stdout: String::new(),
            stderr: String::new(),
        })
    }
}

pub async fn apply_screen_config(
    adb_bin: &str,
    serial: &str,
    width: Option<i32>,
    height: Option<i32>,
    density: Option<i32>,
    cutout_overlay: Option<&str>,
) -> Result<ScreenSimApplyResult, String> {
    let mut resolution_applied = false;
    let mut density_applied = false;
    let mut cutout_applied = false;
    let mut cutout_warning = None;
    let mut messages = Vec::new();
    let mut overall_ok = true;

    if let (Some(w), Some(h)) = (width, height) {
        if w < 240 || h < 240 || w > 5000 || h > 5000 {
            return Err(format!("Resolution {w}x{h} is out of safe bounds (240..5000)."));
        }
        let cmd = format!("wm size {w}x{h}");
        let res = run_adb_shell(adb_bin, serial, &cmd).await?;
        if res.success {
            resolution_applied = true;
            messages.push(format!("Resolution set to {w}x{h}"));
        } else {
            overall_ok = false;
            messages.push(format!("Failed to set resolution: {}", res.message));
        }
    }

    if let Some(dpi) = density {
        if !(120..=800).contains(&dpi) {
            return Err(format!("Density {dpi} dpi is out of safe bounds (120..800)."));
        }
        let cmd = format!("wm density {dpi}");
        let res = run_adb_shell(adb_bin, serial, &cmd).await?;
        if res.success {
            density_applied = true;
            messages.push(format!("Density set to {dpi} dpi"));
        } else {
            overall_ok = false;
            messages.push(format!("Failed to set density: {}", res.message));
        }
    }

    if let Some(overlay) = cutout_overlay {
        let res = set_cutout_overlay(adb_bin, serial, Some(overlay)).await?;
        if res.success {
            cutout_applied = true;
            messages.push(res.message);
        } else {
            // Cutout emulation is optional on some OEM ROMs; report warning without failing size/density
            cutout_warning = Some(res.message.clone());
            messages.push(res.message);
        }
    }

    let state = get_screen_sim_state(adb_bin, serial).await?;

    Ok(ScreenSimApplyResult {
        success: overall_ok,
        resolution_applied,
        density_applied,
        cutout_applied,
        cutout_warning,
        messages,
        state,
    })
}

pub async fn reset_screen_config(
    adb_bin: &str,
    serial: &str,
) -> Result<ScreenSimApplyResult, String> {
    let mut messages = Vec::new();
    let mut overall_ok = true;

    let size_res = run_adb_shell(adb_bin, serial, "wm size reset").await?;
    let resolution_applied = size_res.success;
    if size_res.success {
        messages.push("Resolution reset to physical".to_string());
    } else {
        overall_ok = false;
        messages.push(format!("Failed to reset resolution: {}", size_res.message));
    }

    let density_res = run_adb_shell(adb_bin, serial, "wm density reset").await?;
    let density_applied = density_res.success;
    if density_res.success {
        messages.push("Density reset to physical".to_string());
    } else {
        overall_ok = false;
        messages.push(format!("Failed to reset density: {}", density_res.message));
    }

    let cutout_res = set_cutout_overlay(adb_bin, serial, None).await?;
    let cutout_applied = cutout_res.success;
    let cutout_warning = if cutout_res.success {
        messages.push(cutout_res.message);
        None
    } else {
        messages.push(cutout_res.message.clone());
        Some(cutout_res.message)
    };

    let state = get_screen_sim_state(adb_bin, serial).await?;

    Ok(ScreenSimApplyResult {
        success: overall_ok,
        resolution_applied,
        density_applied,
        cutout_applied,
        cutout_warning,
        messages,
        state,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_cutout_overlays() {
        let sample = "\
android
[ ] com.android.internal.display.cutout.emulation.corner
[ ] com.android.internal.display.cutout.emulation.double
[x] com.android.internal.display.cutout.emulation.hole
[ ] com.android.internal.display.cutout.emulation.tall
[ ] com.android.internal.display.cutout.emulation.waterfall
[ ] com.android.theme.icon.roundedrect
";
        let parsed = parse_cutout_overlays(sample);
        assert_eq!(parsed.len(), 5);
        assert!(!parsed[0].enabled);
        assert_eq!(parsed[0].label, "Corner Cutout");
        assert!(parsed[2].enabled);
        assert_eq!(parsed[2].label, "Punch Hole");
        assert_eq!(parsed[2].package_name, "com.android.internal.display.cutout.emulation.hole");
    }

    #[test]
    fn test_compute_dp_metrics() {
        let (bucket, vp, sw) = compute_dp_metrics(1080, 2400, 420);
        assert_eq!(bucket, "xxhdpi");
        assert_eq!(vp, "411×914 dp");
        assert_eq!(sw, 411);

        let (bucket2, vp2, sw2) = compute_dp_metrics(1440, 3120, 560);
        assert_eq!(bucket2, "xxxhdpi");
        assert_eq!(vp2, "411×891 dp");
        assert_eq!(sw2, 411);

        let (bucket3, vp3, sw3) = compute_dp_metrics(720, 1600, 300);
        assert_eq!(bucket3, "xhdpi");
        assert_eq!(vp3, "384×853 dp");
        assert_eq!(sw3, 384);
    }

    #[test]
    fn test_parse_size_pair() {
        assert_eq!(parse_size_pair("1080x2340"), Some((1080, 2340)));
        assert_eq!(parse_size_pair(" 720 X 1600 "), Some((720, 1600)));
        assert_eq!(parse_size_pair("invalid"), None);
    }

    #[test]
    fn test_validate_overlay_package() {
        assert!(validate_overlay_package("com.android.internal.display.cutout.emulation.hole").is_ok());
        assert!(validate_overlay_package("bad; rm -rf /").is_err());
        assert!(validate_overlay_package("").is_err());
    }
}
