use crate::adb::client::{run_adb, run_adb_shell};
use crate::models::CommandResult;
use std::process::Stdio;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

use super::parsers::{parse_exit_info, parse_gfx_info};
use super::{
    ensure_parent_dir, validate_package_name, AppExitReason, GfxInfoSummary, PerfRenderFlags,
};

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const REMOTE_TRACE_PATH: &str = "/data/misc/perfetto-traces/adb_toolkit_trace.perfetto-trace";
const SYSPROPS_TRANSACTION_CODE: &str = "1599295570";

pub async fn get_app_exit_info(
    adb_bin: &str,
    serial: &str,
    package_name: Option<&str>,
) -> Result<Vec<AppExitReason>, String> {
    let cmd = match package_name {
        Some(pkg) if !pkg.trim().is_empty() => {
            let valid = validate_package_name(pkg)?;
            format!("dumpsys activity exit-info {valid}")
        }
        _ => "dumpsys activity exit-info".to_string(),
    };

    let res = run_adb_shell(adb_bin, serial, &cmd).await?;
    if !res.success && res.stdout.is_empty() {
        return Err(if res.stderr.is_empty() {
            res.message
        } else {
            res.stderr
        });
    }

    Ok(parse_exit_info(&res.stdout))
}

pub async fn get_gfx_info(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<GfxInfoSummary, String> {
    let valid = validate_package_name(package_name)?;
    let cmd = format!("dumpsys gfxinfo {valid}");
    let res = run_adb_shell(adb_bin, serial, &cmd).await?;
    if !res.success && res.stdout.is_empty() {
        return Err(if res.stderr.is_empty() {
            res.message
        } else {
            res.stderr
        });
    }

    Ok(parse_gfx_info(valid, &res.stdout))
}

pub async fn reset_gfx_info(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<CommandResult, String> {
    let valid = validate_package_name(package_name)?;
    let cmd = format!("dumpsys gfxinfo {valid} reset");
    run_adb_shell(adb_bin, serial, &cmd).await
}

fn build_perfetto_config(duration_secs: u64) -> String {
    let duration_ms = duration_secs * 1000;
    format!(
        r#"buffers: {{
  size_kb: 32768
  fill_policy: RING_BUFFER
}}
data_sources: {{
  config {{
    name: "linux.ftrace"
    ftrace_config {{
      ftrace_events: "sched/sched_switch"
      ftrace_events: "sched/sched_wakeup"
      ftrace_events: "power/cpu_frequency"
      ftrace_events: "power/cpu_idle"
      atrace_categories: "gfx"
      atrace_categories: "input"
      atrace_categories: "view"
      atrace_categories: "wm"
      atrace_categories: "am"
      atrace_categories: "res"
      atrace_categories: "dalvik"
      atrace_categories: "binder_driver"
    }}
  }}
}}
data_sources: {{
  config {{
    name: "android.surfaceflinger.frametimeline"
  }}
}}
duration_ms: {duration_ms}
"#
    )
}

pub async fn capture_perfetto_trace(
    adb_bin: &str,
    serial: &str,
    duration_secs: u64,
    save_path: &str,
) -> Result<CommandResult, String> {
    let clamped = duration_secs.clamp(1, 60);
    let target = save_path.trim();
    if target.is_empty() {
        return Err("Save path cannot be empty.".to_string());
    }
    ensure_parent_dir(target)?;

    let config = build_perfetto_config(clamped);

    let mut cmd = Command::new(adb_bin);
    cmd.args([
        "-s",
        serial,
        "shell",
        "perfetto",
        "--txt",
        "-c",
        "-",
        "-o",
        REMOTE_TRACE_PATH,
    ])
    .stdin(Stdio::piped())
    .stdout(Stdio::piped())
    .stderr(Stdio::piped());

    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start perfetto via adb: {e}"))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(config.as_bytes())
            .await
            .map_err(|e| format!("Failed to write perfetto config: {e}"))?;
        stdin
            .shutdown()
            .await
            .map_err(|e| format!("Failed to close perfetto stdin: {e}"))?;
    }

    let output = child
        .wait_with_output()
        .await
        .map_err(|e| format!("Failed waiting for perfetto: {e}"))?;

    let trace_stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let trace_stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if !output.status.success() {
        let _ = run_adb_shell(adb_bin, serial, &format!("rm -f {REMOTE_TRACE_PATH}")).await;
        return Ok(CommandResult {
            success: false,
            message: if !trace_stderr.is_empty() {
                trace_stderr.clone()
            } else if !trace_stdout.is_empty() {
                trace_stdout.clone()
            } else {
                format!("perfetto exited with status {}", output.status)
            },
            stdout: trace_stdout,
            stderr: trace_stderr,
        });
    }

    let pull_res = run_adb(adb_bin, &["-s", serial, "pull", REMOTE_TRACE_PATH, target]).await;
    let _ = run_adb_shell(adb_bin, serial, &format!("rm -f {REMOTE_TRACE_PATH}")).await;

    let pull_res = pull_res?;
    if !pull_res.success {
        return Ok(pull_res);
    }

    Ok(CommandResult {
        success: true,
        message: format!("Captured {clamped}s Perfetto trace to {target}"),
        stdout: if pull_res.stdout.is_empty() {
            trace_stdout
        } else {
            pull_res.stdout
        },
        stderr: pull_res.stderr,
    })
}

pub async fn capture_bugreport(
    adb_bin: &str,
    serial: &str,
    save_path: &str,
) -> Result<CommandResult, String> {
    let target = save_path.trim();
    if target.is_empty() {
        return Err("Save path cannot be empty.".to_string());
    }
    ensure_parent_dir(target)?;

    let res = run_adb(adb_bin, &["-s", serial, "bugreport", target]).await?;
    if res.success {
        Ok(CommandResult {
            success: true,
            message: format!("Bugreport saved to {target}"),
            stdout: res.stdout,
            stderr: res.stderr,
        })
    } else {
        Ok(res)
    }
}

pub async fn get_perf_render_flags(
    adb_bin: &str,
    serial: &str,
) -> Result<PerfRenderFlags, String> {
    let (overdraw_res, profile_res) = tokio::join!(
        run_adb_shell(adb_bin, serial, "getprop debug.hwui.overdraw"),
        run_adb_shell(adb_bin, serial, "getprop debug.hwui.profile"),
    );

    let overdraw = overdraw_res
        .ok()
        .filter(|r| r.success && !r.stdout.trim().is_empty())
        .map(|r| r.stdout.trim().to_string())
        .unwrap_or_else(|| "false".to_string());

    let profile_mode = profile_res
        .ok()
        .filter(|r| r.success && !r.stdout.trim().is_empty())
        .map(|r| r.stdout.trim().to_string())
        .unwrap_or_else(|| "false".to_string());

    Ok(PerfRenderFlags {
        overdraw,
        profile_mode,
    })
}

fn validate_overdraw(value: &str) -> Result<&str, String> {
    match value.trim() {
        "false" | "show" | "show_deuteranomaly" => Ok(value.trim()),
        other => Err(format!("Unsupported debug.hwui.overdraw value: {other}")),
    }
}

fn validate_profile_mode(value: &str) -> Result<&str, String> {
    match value.trim() {
        "false" | "true" | "visual_bars" => Ok(value.trim()),
        other => Err(format!("Unsupported debug.hwui.profile value: {other}")),
    }
}

pub async fn set_perf_render_flags(
    adb_bin: &str,
    serial: &str,
    overdraw: Option<&str>,
    profile_mode: Option<&str>,
) -> Result<CommandResult, String> {
    let mut commands = Vec::new();

    if let Some(ov) = overdraw {
        let valid = validate_overdraw(ov)?;
        commands.push(format!("setprop debug.hwui.overdraw {valid}"));
    }

    if let Some(pm) = profile_mode {
        let valid = validate_profile_mode(pm)?;
        commands.push(format!("setprop debug.hwui.profile {valid}"));
    }

    if commands.is_empty() {
        return Ok(CommandResult {
            success: true,
            message: "No render flags changed".to_string(),
            stdout: String::new(),
            stderr: String::new(),
        });
    }

    let mut last_stdout = Vec::new();
    let mut last_stderr = Vec::new();

    for cmd in commands {
        let res = run_adb_shell(adb_bin, serial, &cmd).await?;
        if !res.stdout.is_empty() {
            last_stdout.push(res.stdout);
        }
        if !res.stderr.is_empty() {
            last_stderr.push(res.stderr);
        }
        if !res.success {
            return Ok(CommandResult {
                success: false,
                message: res.message,
                stdout: last_stdout.join("\n"),
                stderr: last_stderr.join("\n"),
            });
        }
    }

    // Best-effort poke so Android reloads HWUI debug properties immediately.
    let _ = run_adb_shell(
        adb_bin,
        serial,
        &format!("service call activity {SYSPROPS_TRANSACTION_CODE}"),
    )
    .await;

    Ok(CommandResult {
        success: true,
        message: "Updated HWUI render flags".to_string(),
        stdout: last_stdout.join("\n"),
        stderr: last_stderr.join("\n"),
    })
}
