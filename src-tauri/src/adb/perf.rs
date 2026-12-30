use crate::adb::client::{run_adb, run_adb_shell};
use crate::models::CommandResult;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Stdio;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const REMOTE_TRACE_PATH: &str = "/data/misc/perfetto-traces/adb_toolkit_trace.perfetto-trace";
const SYSPROPS_TRANSACTION_CODE: &str = "1599295570";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppExitReason {
    pub pid: Option<i32>,
    pub process: String,
    pub timestamp: String,
    pub reason: String,
    pub subreason: Option<String>,
    pub status: Option<i32>,
    pub importance: Option<String>,
    pub pss: Option<String>,
    pub rss: Option<String>,
    pub description: Option<String>,
    pub raw: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GfxFrameBucket {
    pub range_ms: String,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GfxInfoSummary {
    pub package_name: String,
    pub total_frames: u64,
    pub janky_frames: u64,
    pub janky_percent: f64,
    pub p50_ms: Option<f64>,
    pub p90_ms: Option<f64>,
    pub p95_ms: Option<f64>,
    pub p99_ms: Option<f64>,
    pub histogram: Vec<GfxFrameBucket>,
    pub raw_summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PerfRenderFlags {
    pub overdraw: String,
    pub profile_mode: String,
}

fn validate_package_name(package_name: &str) -> Result<&str, String> {
    let trimmed = package_name.trim();
    if trimmed.is_empty() {
        return Err("Package name cannot be empty.".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == ':')
    {
        return Err(format!("Invalid package name: {trimmed}"));
    }
    Ok(trimmed)
}

fn ensure_parent_dir(save_path: &str) -> Result<(), String> {
    let path = PathBuf::from(save_path.trim());
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create directory {}: {e}", parent.display()))?;
        }
    }
    Ok(())
}

/// Extracts the value for `key=` from a dumpsys exit-info line, stopping at the next known key.
fn extract_kv_value(line: &str, key: &str, stop_keys: &[&str]) -> Option<String> {
    let needle = format!("{key}=");
    let start_pos = line
        .match_indices(&needle)
        .find(|(idx, _)| {
            *idx == 0
                || line[..*idx]
                    .chars()
                    .last()
                    .map(|c| c.is_whitespace())
                    .unwrap_or(false)
        })
        .map(|(idx, _)| idx + needle.len())?;

    let rest = &line[start_pos..];
    let mut end_pos = rest.len();

    for stop in stop_keys {
        let stop_needle = format!(" {stop}=");
        if let Some(pos) = rest.find(&stop_needle) {
            if pos < end_pos {
                end_pos = pos;
            }
        }
    }

    let val = rest[..end_pos].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}

/// Normalizes values like `"10 (USER REQUESTED)"` -> `"USER REQUESTED"`, preserving inner parens
/// like `"4 (APP CRASH(EXCEPTION))"` -> `"APP CRASH(EXCEPTION)"`.
fn extract_label_or_raw(value: &str) -> String {
    let trimmed = value.trim();
    if let (Some(open), Some(close)) = (trimmed.find('('), trimmed.rfind(')')) {
        if close > open {
            let inner = trimmed[open + 1..close].trim();
            if !inner.is_empty() {
                return inner.to_string();
            }
        }
    }
    trimmed.to_string()
}

pub fn parse_exit_info(output: &str) -> Vec<AppExitReason> {
    let mut blocks: Vec<Vec<&str>> = Vec::new();
    let mut current: Option<Vec<&str>> = None;

    for line in output.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("ApplicationExitInfo #") {
            if let Some(block) = current.take() {
                blocks.push(block);
            }
            current = Some(vec![trimmed]);
        } else if let Some(ref mut block) = current {
            if trimmed.is_empty() || trimmed.starts_with("Historical Process Exit for ") {
                if !block.is_empty() {
                    blocks.push(std::mem::take(block));
                }
                current = None;
            } else {
                block.push(trimmed);
            }
        }
    }
    if let Some(block) = current {
        if !block.is_empty() {
            blocks.push(block);
        }
    }

    const ALL_KEYS: &[&str] = &[
        "timestamp",
        "pid",
        "realUid",
        "packageUid",
        "definingUid",
        "user",
        "process",
        "reason",
        "subreason",
        "status",
        "importance",
        "pss",
        "rss",
        "description",
        "state",
        "trace",
    ];

    blocks
        .into_iter()
        .filter_map(|lines| {
            let mut pid = None;
            let mut process = String::new();
            let mut timestamp = String::new();
            let mut reason = String::new();
            let mut subreason = None;
            let mut status = None;
            let mut importance = None;
            let mut pss = None;
            let mut rss = None;
            let mut description = None;

            for line in &lines {
                if timestamp.is_empty() {
                    if let Some(v) = extract_kv_value(line, "timestamp", ALL_KEYS) {
                        timestamp = v;
                    }
                }
                if pid.is_none() {
                    if let Some(v) = extract_kv_value(line, "pid", ALL_KEYS) {
                        pid = v.parse::<i32>().ok();
                    }
                }
                if process.is_empty() {
                    if let Some(v) = extract_kv_value(line, "process", ALL_KEYS) {
                        process = v;
                    }
                }
                if reason.is_empty() {
                    if let Some(v) = extract_kv_value(line, "reason", ALL_KEYS) {
                        reason = extract_label_or_raw(&v);
                    }
                }
                if subreason.is_none() {
                    if let Some(v) = extract_kv_value(line, "subreason", ALL_KEYS) {
                        subreason = Some(extract_label_or_raw(&v));
                    }
                }
                if status.is_none() {
                    if let Some(v) = extract_kv_value(line, "status", ALL_KEYS) {
                        status = v.parse::<i32>().ok();
                    }
                }
                if importance.is_none() {
                    if let Some(v) = extract_kv_value(line, "importance", ALL_KEYS) {
                        importance = Some(v);
                    }
                }
                if pss.is_none() {
                    if let Some(v) = extract_kv_value(line, "pss", ALL_KEYS) {
                        pss = Some(v);
                    }
                }
                if rss.is_none() {
                    if let Some(v) = extract_kv_value(line, "rss", ALL_KEYS) {
                        rss = Some(v);
                    }
                }
                if description.is_none() {
                    if let Some(v) = extract_kv_value(line, "description", ALL_KEYS) {
                        if v != "null" {
                            description = Some(v);
                        }
                    }
                }
            }

            if process.is_empty() && reason.is_empty() && timestamp.is_empty() {
                return None;
            }

            Some(AppExitReason {
                pid,
                process,
                timestamp,
                reason: if reason.is_empty() {
                    "UNKNOWN".to_string()
                } else {
                    reason
                },
                subreason,
                status,
                importance,
                pss,
                rss,
                description,
                raw: lines.join("\n"),
            })
        })
        .collect()
}

fn parse_ms_value(text: &str) -> Option<f64> {
    let cleaned = text.trim().trim_end_matches("ms").trim();
    cleaned.parse::<f64>().ok()
}

pub fn parse_gfx_info(package_name: &str, output: &str) -> GfxInfoSummary {
    let mut total_frames: u64 = 0;
    let mut janky_frames: u64 = 0;
    let mut janky_percent: Option<f64> = None;
    let mut p50_ms: Option<f64> = None;
    let mut p90_ms: Option<f64> = None;
    let mut p95_ms: Option<f64> = None;
    let mut p99_ms: Option<f64> = None;
    let mut histogram: Vec<GfxFrameBucket> = Vec::new();
    let mut summary_lines: Vec<&str> = Vec::new();

    for line in output.lines() {
        let trimmed = line.trim();

        if let Some(rest) = trimmed.strip_prefix("Total frames rendered:") {
            summary_lines.push(trimmed);
            if let Ok(n) = rest.trim().parse::<u64>() {
                total_frames = n;
            }
        } else if let Some(rest) = trimmed.strip_prefix("Janky frames:") {
            summary_lines.push(trimmed);
            let rest = rest.trim();
            let mut parts = rest.split_whitespace();
            if let Some(count_str) = parts.next() {
                if let Ok(n) = count_str.parse::<u64>() {
                    janky_frames = n;
                }
            }
            if let (Some(open), Some(close)) = (rest.find('('), rest.find(')')) {
                if close > open {
                    let pct = rest[open + 1..close].trim().trim_end_matches('%').trim();
                    if let Ok(p) = pct.parse::<f64>() {
                        janky_percent = Some(p);
                    }
                }
            }
        } else if let Some(rest) = trimmed.strip_prefix("50th percentile:") {
            summary_lines.push(trimmed);
            p50_ms = parse_ms_value(rest);
        } else if let Some(rest) = trimmed.strip_prefix("90th percentile:") {
            summary_lines.push(trimmed);
            p90_ms = parse_ms_value(rest);
        } else if let Some(rest) = trimmed.strip_prefix("95th percentile:") {
            summary_lines.push(trimmed);
            p95_ms = parse_ms_value(rest);
        } else if let Some(rest) = trimmed.strip_prefix("99th percentile:") {
            summary_lines.push(trimmed);
            p99_ms = parse_ms_value(rest);
        } else if let Some(rest) = trimmed.strip_prefix("HISTOGRAM:") {
            summary_lines.push(trimmed);
            for token in rest.split_whitespace() {
                if let Some((range, count_str)) = token.split_once('=') {
                    if let Ok(count) = count_str.parse::<u64>() {
                        if count > 0 {
                            histogram.push(GfxFrameBucket {
                                range_ms: range.to_string(),
                                count,
                            });
                        }
                    }
                }
            }
        } else if trimmed.starts_with("Number Missed Vsync:")
            || trimmed.starts_with("Number High input latency:")
            || trimmed.starts_with("Number Slow UI thread:")
            || trimmed.starts_with("Number Slow bitmap uploads:")
            || trimmed.starts_with("Number Slow issue draw commands:")
            || trimmed.starts_with("Number Frame deadline missed:")
        {
            summary_lines.push(trimmed);
        }
    }

    let computed_janky_percent = match janky_percent {
        Some(p) => p,
        None if total_frames > 0 => {
            ((janky_frames as f64 / total_frames as f64) * 10000.0).round() / 100.0
        }
        None => 0.0,
    };

    GfxInfoSummary {
        package_name: package_name.to_string(),
        total_frames,
        janky_frames,
        janky_percent: computed_janky_percent,
        p50_ms,
        p90_ms,
        p95_ms,
        p99_ms,
        histogram,
        raw_summary: if summary_lines.is_empty() {
            output.trim().to_string()
        } else {
            summary_lines.join("\n")
        },
    }
}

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_exit_info_multiple_entries() {
        let sample = r#"
ACTIVITY MANAGER PROCESS EXIT INFO (dumpsys activity exit-info)
  Historical Process Exit for uid=10234
        ApplicationExitInfo #0:
          timestamp=2025-03-15 14:22:08.123 pid=12345 realUid=10234 packageUid=10234 definingUid=10234 user=0
          process=com.example.app reason=10 (USER REQUESTED) subreason=21 (FORCE STOP) status=0
          importance=100 pss=45MB rss=112MB description=stop com.example.app due to from pid 999 state=empty trace=null
        ApplicationExitInfo #1:
          timestamp=2025-03-15 14:10:01.004 pid=9876 realUid=10234 packageUid=10234 definingUid=10234 user=0
          process=com.example.app:worker reason=4 (APP CRASH(EXCEPTION)) subreason=0 (UNKNOWN) status=0
          importance=300 pss=22MB rss=80MB description=crash state=empty trace=/data/system/procexitstore/trace.pb
"#;

        let items = parse_exit_info(sample);
        assert_eq!(items.len(), 2);

        let first = &items[0];
        assert_eq!(first.pid, Some(12345));
        assert_eq!(first.process, "com.example.app");
        assert_eq!(first.timestamp, "2025-03-15 14:22:08.123");
        assert_eq!(first.reason, "USER REQUESTED");
        assert_eq!(first.subreason.as_deref(), Some("FORCE STOP"));
        assert_eq!(first.status, Some(0));
        assert_eq!(first.importance.as_deref(), Some("100"));
        assert_eq!(first.pss.as_deref(), Some("45MB"));
        assert_eq!(first.rss.as_deref(), Some("112MB"));
        assert_eq!(
            first.description.as_deref(),
            Some("stop com.example.app due to from pid 999")
        );
        assert!(first.raw.contains("ApplicationExitInfo #0:"));

        let second = &items[1];
        assert_eq!(second.pid, Some(9876));
        assert_eq!(second.process, "com.example.app:worker");
        assert_eq!(second.reason, "APP CRASH(EXCEPTION)");
        assert_eq!(second.subreason.as_deref(), Some("UNKNOWN"));
        assert_eq!(second.importance.as_deref(), Some("300"));
        assert_eq!(second.description.as_deref(), Some("crash"));
    }

    #[test]
    fn parses_exit_info_anr_and_low_memory() {
        let sample = r#"
        ApplicationExitInfo #0:
          timestamp=2025-04-01 09:00:00.000 pid=4200 realUid=10100 packageUid=10100 definingUid=10100 user=0
          process=com.foo.bar reason=6 (ANR) subreason=0 (UNKNOWN) status=0
          importance=100 pss=120MB rss=210MB description=Input dispatching timed out state=empty trace=null
        ApplicationExitInfo #1:
          timestamp=2025-04-01 08:55:12.456 pid=3100 realUid=10100 packageUid=10100 definingUid=10100 user=0
          process=com.foo.bar reason=3 (LOW_MEMORY) subreason=0 (UNKNOWN) status=0
          importance=400 pss=60MB rss=95MB description=null state=empty trace=null
"#;

        let items = parse_exit_info(sample);
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].reason, "ANR");
        assert_eq!(
            items[0].description.as_deref(),
            Some("Input dispatching timed out")
        );
        assert_eq!(items[1].reason, "LOW_MEMORY");
        assert_eq!(items[1].description, None);
    }

    #[test]
    fn parses_gfx_info_summary_and_histogram() {
        let sample = r#"
Applications Graphics Acceleration Info:
Uptime: 12345678 Realtime: 23456789

** Graphics info for pid 12345 [com.example.app] **

Stats since: 12000000ns
Total frames rendered: 1420
Janky frames: 42 (2.96%)
Janky frames (legacy): 38 (2.68%)
50th percentile: 6ms
90th percentile: 12ms
95th percentile: 18ms
99th percentile: 32ms
Number Missed Vsync: 5
Number High input latency: 2
HISTOGRAM: 5ms=812 6ms=240 7ms=110 8ms=0 16ms=35 32ms=12 100ms=0
"#;

        let summary = parse_gfx_info("com.example.app", sample);
        assert_eq!(summary.package_name, "com.example.app");
        assert_eq!(summary.total_frames, 1420);
        assert_eq!(summary.janky_frames, 42);
        assert!((summary.janky_percent - 2.96).abs() < 0.001);
        assert_eq!(summary.p50_ms, Some(6.0));
        assert_eq!(summary.p90_ms, Some(12.0));
        assert_eq!(summary.p95_ms, Some(18.0));
        assert_eq!(summary.p99_ms, Some(32.0));
        assert_eq!(
            summary.histogram,
            vec![
                GfxFrameBucket {
                    range_ms: "5ms".to_string(),
                    count: 812
                },
                GfxFrameBucket {
                    range_ms: "6ms".to_string(),
                    count: 240
                },
                GfxFrameBucket {
                    range_ms: "7ms".to_string(),
                    count: 110
                },
                GfxFrameBucket {
                    range_ms: "16ms".to_string(),
                    count: 35
                },
                GfxFrameBucket {
                    range_ms: "32ms".to_string(),
                    count: 12
                },
            ]
        );
        assert!(summary.raw_summary.contains("Total frames rendered: 1420"));
        assert!(summary.raw_summary.contains("Number Missed Vsync: 5"));
    }

    #[test]
    fn parses_gfx_info_computes_janky_percent_when_missing() {
        let sample = r#"
Total frames rendered: 200
Janky frames: 25
50th percentile: 7.5ms
"#;
        let summary = parse_gfx_info("com.test.app", sample);
        assert_eq!(summary.total_frames, 200);
        assert_eq!(summary.janky_frames, 25);
        assert!((summary.janky_percent - 12.5).abs() < 0.001);
        assert_eq!(summary.p50_ms, Some(7.5));
        assert_eq!(summary.p90_ms, None);
    }

    #[test]
    fn validates_package_name() {
        assert!(validate_package_name("com.example.app").is_ok());
        assert!(validate_package_name("com.example.app:worker").is_ok());
        assert!(validate_package_name("").is_err());
        assert!(validate_package_name("com.example.app; rm -rf /").is_err());
    }
}
