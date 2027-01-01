mod metrics;

pub use metrics::*;

use crate::adb::client::run_adb_shell;
use crate::adb::devices::{parse_wm_density, parse_wm_size};
use crate::models::{CommandResult, ScreenSimApplyResult, ScreenSimState};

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
