use std::time::Duration;
use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};

use crate::adb::client::{run_adb_bytes, run_adb_shell};
use crate::models::CommandResult;

use super::xml::{extract_xml_payload, parse_ui_hierarchy_xml};
use super::{parse_png_dimensions, UiDebugFlags, UiSnapshot};

/// Maximum time to wait for `uiautomator dump` before returning screenshot-only.
const UI_DUMP_TIMEOUT_SECS: u64 = 5;

/// SYSPROPS_TRANSACTION tells ActivityManager to reload `debug.*` system properties immediately.
const SYSPROPS_TRANSACTION: &str = "service call activity 1599295570";

fn normalize_overdraw_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "show" => "show".to_string(),
        "show_deuteranomaly" => "show_deuteranomaly".to_string(),
        _ => "false".to_string(),
    }
}

async fn dump_hierarchy_xml(adb_bin: &str, serial: &str) -> Result<String, String> {
    // Single-roundtrip fast path: --compressed skips redundant layout wrappers
    // and avoids the slow failing /dev/tty attempt under `exec-out` on Android 12+.
    let fast_cmd = "uiautomator dump --compressed /data/local/tmp/uidump.xml >/dev/null 2>&1 && cat /data/local/tmp/uidump.xml";
    if let Ok(res) = run_adb_shell(adb_bin, serial, fast_cmd).await {
        if let Some(xml) = extract_xml_payload(&res.stdout) {
            return Ok(xml);
        }
    }

    // Fallback: uncompressed dump to /sdcard/window_dump.xml in a single shell call
    let fallback_cmd =
        "uiautomator dump /sdcard/window_dump.xml >/dev/null 2>&1 && cat /sdcard/window_dump.xml";
    let res = run_adb_shell(adb_bin, serial, fallback_cmd).await?;
    extract_xml_payload(&res.stdout).ok_or_else(|| {
        "uiautomator dump completed, but no valid <hierarchy> XML was returned.".to_string()
    })
}

pub async fn capture_ui_snapshot(adb_bin: &str, serial: &str) -> Result<UiSnapshot, String> {
    let screencap_args = ["-s", serial, "exec-out", "screencap", "-p"];
    let (png_res, xml_timed) = tokio::join!(
        run_adb_bytes(adb_bin, &screencap_args),
        tokio::time::timeout(
            Duration::from_secs(UI_DUMP_TIMEOUT_SECS),
            dump_hierarchy_xml(adb_bin, serial),
        ),
    );

    let png_bytes = png_res.map_err(|e| format!("Failed to capture screenshot: {e}"))?;

    // If uiautomator times out (e.g. infinite loading spinner/video) or fails,
    // still return the screenshot immediately so capture/refresh never hangs.
    let raw_xml = match xml_timed {
        Ok(Ok(xml)) => xml,
        _ => String::new(),
    };

    let (root, node_count) = if raw_xml.is_empty() {
        (None, 0)
    } else {
        parse_ui_hierarchy_xml(&raw_xml).unwrap_or((None, 0))
    };

    let (mut screen_width, mut screen_height) =
        parse_png_dimensions(&png_bytes).unwrap_or((0, 0));

    if screen_width == 0 || screen_height == 0 {
        if let Some(ref b) = root.as_ref().and_then(|n| n.bounds.as_ref()) {
            screen_width = b.right.max(b.width);
            screen_height = b.bottom.max(b.height);
        }
    }

    let encoded = BASE64_STANDARD.encode(&png_bytes);
    let screen_data_url = format!("data:image/png;base64,{encoded}");

    Ok(UiSnapshot {
        captured_at: chrono::Utc::now().to_rfc3339(),
        screen_data_url,
        screen_width,
        screen_height,
        node_count,
        root,
        raw_xml,
    })
}

pub async fn tap_point(
    adb_bin: &str,
    serial: &str,
    x: i32,
    y: i32,
) -> Result<CommandResult, String> {
    let cmd = format!("input tap {x} {y}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn get_ui_debug_flags(adb_bin: &str, serial: &str) -> Result<UiDebugFlags, String> {
    let (layout_res, overdraw_res) = tokio::join!(
        run_adb_shell(adb_bin, serial, "getprop debug.layout"),
        run_adb_shell(adb_bin, serial, "getprop debug.hwui.overdraw"),
    );

    let layout_raw = layout_res
        .ok()
        .filter(|r| r.success)
        .map(|r| r.stdout.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let layout_bounds = layout_raw == "true" || layout_raw == "1";

    let overdraw = overdraw_res
        .ok()
        .filter(|r| r.success)
        .map(|r| normalize_overdraw_mode(&r.stdout))
        .unwrap_or_else(|| "false".to_string());

    Ok(UiDebugFlags {
        layout_bounds,
        overdraw,
    })
}

pub async fn set_layout_bounds(
    adb_bin: &str,
    serial: &str,
    enabled: bool,
) -> Result<CommandResult, String> {
    let val = if enabled { "true" } else { "false" };
    let res = run_adb_shell(adb_bin, serial, &format!("setprop debug.layout {val}")).await?;
    if !res.success {
        return Ok(CommandResult {
            success: false,
            message: format!("Failed to set debug.layout: {}", res.message),
            stdout: res.stdout,
            stderr: res.stderr,
        });
    }

    // Best-effort broadcast to trigger immediate redraw on running activities
    let _ = run_adb_shell(adb_bin, serial, SYSPROPS_TRANSACTION).await;

    Ok(CommandResult {
        success: true,
        message: if enabled {
            "Layout bounds enabled".to_string()
        } else {
            "Layout bounds disabled".to_string()
        },
        stdout: res.stdout,
        stderr: res.stderr,
    })
}

pub async fn set_gpu_overdraw(
    adb_bin: &str,
    serial: &str,
    mode: &str,
) -> Result<CommandResult, String> {
    let normalized = match mode.trim() {
        "false" | "off" | "Off" | "" => "false",
        "show" => "show",
        "show_deuteranomaly" => "show_deuteranomaly",
        other => {
            return Err(format!(
                "Invalid GPU overdraw mode '{other}'. Expected 'false', 'show', or 'show_deuteranomaly'."
            ));
        }
    };

    let res = run_adb_shell(
        adb_bin,
        serial,
        &format!("setprop debug.hwui.overdraw {normalized}"),
    )
    .await?;
    if !res.success {
        return Ok(CommandResult {
            success: false,
            message: format!("Failed to set debug.hwui.overdraw: {}", res.message),
            stdout: res.stdout,
            stderr: res.stderr,
        });
    }

    // Best-effort broadcast to trigger immediate redraw
    let _ = run_adb_shell(adb_bin, serial, SYSPROPS_TRANSACTION).await;

    let label = match normalized {
        "show" => "Show",
        "show_deuteranomaly" => "Show (Deuteranomaly)",
        _ => "Off",
    };

    Ok(CommandResult {
        success: true,
        message: format!("GPU overdraw set to {label}"),
        stdout: res.stdout,
        stderr: res.stderr,
    })
}
