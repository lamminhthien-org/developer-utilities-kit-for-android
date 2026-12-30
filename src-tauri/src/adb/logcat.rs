use crate::adb::client::run_adb;
use crate::adb::monitor::get_app_pids;
use crate::models::{AppState, LogcatConfig, LogcatEntry};
use once_cell::sync::Lazy;
use regex::Regex;
use std::collections::HashSet;
use std::process::Stdio;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::watch;
use uuid::Uuid;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

static LOGCAT_TIME_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(
        r"^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+([VDIWEFS])/([^\s(]+)\(\s*(\d+)\):\s*(.*)$",
    )
    .expect("valid logcat regex")
});

/// Detects whether a logcat entry represents a crash, fatal exception, ANR, or native signal.
pub fn is_crash_line(level: &str, tag: &str, message: &str) -> bool {
    let tag_lower = tag.to_ascii_lowercase();
    let msg_lower = message.to_ascii_lowercase();

    if tag_lower == "androidruntime" && (level == "E" || level == "F") {
        return true;
    }
    if level == "F" {
        return true;
    }
    if msg_lower.contains("fatal exception")
        || msg_lower.contains("fatal signal")
        || msg_lower.contains("anr in ")
        || msg_lower.contains("sigsegv")
        || msg_lower.contains("sigabrt")
        || msg_lower.contains("sigbus")
        || msg_lower.contains("sigill")
        || msg_lower.contains("sigfpe")
        || msg_lower.contains("*** *** *** ***")
        || msg_lower.contains("caused by:")
        || (tag_lower == "debug" && msg_lower.contains("backtrace:"))
    {
        return true;
    }
    false
}

/// Parses a single `adb logcat -v time` line into a `LogcatEntry`.
pub fn parse_logcat_entry(line: &str, force_crash: bool) -> Option<LogcatEntry> {
    let trimmed = line.trim_end();
    if trimmed.is_empty() || trimmed.starts_with("--------- beginning of") {
        return None;
    }
    if let Some(caps) = LOGCAT_TIME_RE.captures(trimmed) {
        let timestamp = caps.get(1)?.as_str().to_string();
        let level = caps.get(2)?.as_str().to_string();
        let tag = caps.get(3)?.as_str().trim().to_string();
        let pid = caps.get(4).map(|m| m.as_str().to_string());
        let message = caps
            .get(5)
            .map(|m| m.as_str().to_string())
            .unwrap_or_default();
        let is_crash = force_crash || is_crash_line(&level, &tag, &message);

        return Some(LogcatEntry {
            id: Uuid::new_v4().to_string(),
            timestamp,
            level,
            tag,
            pid,
            message,
            is_crash,
        });
    }

    None
}

fn entry_matches(
    entry: &LogcatEntry,
    package_name: Option<&str>,
    pids: &HashSet<String>,
    search: Option<&str>,
    crashes_only: bool,
) -> bool {
    if crashes_only && !entry.is_crash {
        return false;
    }

    if let Some(pkg) = package_name.map(str::trim).filter(|s| !s.is_empty()) {
        let pid_match = entry
            .pid
            .as_deref()
            .map(|p| pids.contains(p))
            .unwrap_or(false);
        let pkg_lower = pkg.to_ascii_lowercase();
        let text_match = entry.tag.to_ascii_lowercase().contains(&pkg_lower)
            || entry.message.to_ascii_lowercase().contains(&pkg_lower);
        if !pid_match && !text_match {
            return false;
        }
    }

    if let Some(q) = search.map(str::trim).filter(|s| !s.is_empty()) {
        let needle = q.to_ascii_lowercase();
        if !entry.tag.to_ascii_lowercase().contains(&needle)
            && !entry.message.to_ascii_lowercase().contains(&needle)
        {
            return false;
        }
    }

    true
}

/// Fetches existing crash buffer logs (`adb -s <serial> logcat -b crash -d -v time`).
pub async fn get_crash_logs(
    adb_bin: &str,
    serial: &str,
    package_name: Option<String>,
) -> Result<Vec<LogcatEntry>, String> {
    let pids: HashSet<String> = match package_name.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(pkg) => get_app_pids(adb_bin, serial, pkg)
            .await
            .unwrap_or_default()
            .into_iter()
            .map(|p| p.to_string())
            .collect(),
        None => HashSet::new(),
    };

    let res = run_adb(adb_bin, &["-s", serial, "logcat", "-b", "crash", "-d", "-v", "time"]).await?;
    let mut entries = Vec::new();
    for line in res.stdout.lines() {
        if let Some(entry) = parse_logcat_entry(line, true) {
            if entry_matches(&entry, package_name.as_deref(), &pids, None, false) {
                entries.push(entry);
            }
        }
    }
    Ok(entries)
}

/// Starts streaming `adb -s <serial> logcat`, emitting `logcat-event` messages.
pub async fn start_logcat_stream(
    app: AppHandle,
    state: &AppState,
    adb_bin: String,
    config: LogcatConfig,
) -> Result<(), String> {
    stop_logcat_stream(state).await;

    let initial_pids: HashSet<String> = match config
        .package_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(pkg) => get_app_pids(&adb_bin, &config.serial, pkg)
            .await
            .unwrap_or_default()
            .into_iter()
            .map(|p| p.to_string())
            .collect(),
        None => HashSet::new(),
    };

    let (stop_tx, mut stop_rx) = watch::channel(false);
    let stop_slot = state.logcat_stop_tx.clone();
    *stop_slot.lock().await = Some(stop_tx);

    let buffer = match config.buffer.as_str() {
        "main" | "crash" | "system" | "events" => config.buffer.as_str(),
        _ => "all",
    };
    let force_crash = buffer == "crash";

    let mut args = vec![
        "-s".to_string(),
        config.serial.clone(),
        "logcat".to_string(),
        "-v".to_string(),
        "time".to_string(),
        "-T".to_string(),
        "200".to_string(),
    ];
    if buffer != "all" {
        args.push("-b".to_string());
        args.push(buffer.to_string());
    }

    let mut cmd = Command::new(&adb_bin);
    cmd.args(&args)
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .stdin(Stdio::null());
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            *stop_slot.lock().await = None;
            return Err(format!("Failed to start logcat stream: {e}"));
        }
    };

    let Some(stdout) = child.stdout.take() else {
        let _ = child.kill().await;
        *stop_slot.lock().await = None;
        return Err("Failed to capture logcat stdout.".to_string());
    };

    tokio::spawn(async move {
        let mut lines = BufReader::new(stdout).lines();
        loop {
            tokio::select! {
                _ = stop_rx.changed() => {
                    if *stop_rx.borrow() {
                        break;
                    }
                }
                next = lines.next_line() => {
                    match next {
                        Ok(Some(line)) => {
                            if let Some(entry) = parse_logcat_entry(&line, force_crash) {
                                if entry_matches(
                                    &entry,
                                    config.package_name.as_deref(),
                                    &initial_pids,
                                    config.search.as_deref(),
                                    config.crashes_only,
                                ) {
                                    let _ = app.emit("logcat-event", entry);
                                }
                            }
                        }
                        Ok(None) | Err(_) => break,
                    }
                }
            }
        }

        let _ = child.kill().await;
        *stop_slot.lock().await = None;
    });

    Ok(())
}

/// Stops any active logcat stream.
pub async fn stop_logcat_stream(state: &AppState) {
    let tx = state.logcat_stop_tx.lock().await.take();
    if let Some(sender) = tx {
        let _ = sender.send(true);
    }
}

/// Opens a native OS terminal window connected to `adb -s <serial> shell`.
pub fn open_external_shell(adb_bin: &str, serial: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let escaped_cmd = format!(
            "{} -s {} shell",
            shell_quote_single(adb_bin),
            shell_quote_single(serial)
        );
        let script = format!(
            "tell application \"Terminal\"\nactivate\ndo script \"{}\"\nend tell",
            escaped_cmd.replace('\\', "\\\\").replace('"', "\\\"")
        );
        std::process::Command::new("osascript")
            .args(["-e", &script])
            .spawn()
            .map_err(|e| format!("Failed to open Terminal.app: {e}"))?;
        return Ok(());
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "cmd", "/K", adb_bin, "-s", serial, "shell"])
            .spawn()
            .map_err(|e| format!("Failed to open Command Prompt: {e}"))?;
        return Ok(());
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let shell_cmd = format!("{} -s {} shell", adb_bin, serial);
        let candidates: &[(&str, &[&str])] = &[
            ("x-terminal-emulator", &["-e", "sh", "-c"]),
            ("gnome-terminal", &["--", "sh", "-c"]),
            ("konsole", &["-e", "sh", "-c"]),
            ("xterm", &["-e", "sh", "-c"]),
        ];
        for (bin, args) in candidates {
            if std::process::Command::new(bin)
                .args(*args)
                .arg(&shell_cmd)
                .spawn()
                .is_ok()
            {
                return Ok(());
            }
        }
        Err("No supported terminal emulator found (tried x-terminal-emulator, gnome-terminal, konsole, xterm).".to_string())
    }
}

#[cfg(target_os = "macos")]
fn shell_quote_single(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_logcat_entry_and_crash_detection() {
        let normal = "12-30 13:20:01.005 I/ActivityManager(  651): Start proc 1234:com.example.app";
        let e = parse_logcat_entry(normal, false).unwrap();
        assert_eq!(e.level, "I");
        assert_eq!(e.tag, "ActivityManager");
        assert_eq!(e.pid.as_deref(), Some("651"));
        assert!(!e.is_crash);

        let crash = "12-30 13:20:02.111 E/AndroidRuntime( 1234): FATAL EXCEPTION: main";
        let c = parse_logcat_entry(crash, false).unwrap();
        assert!(c.is_crash);
    }

    #[test]
    fn test_entry_matches_pid_or_package() {
        let mut pids = HashSet::new();
        pids.insert("1234".to_string());

        let by_pid = LogcatEntry {
            id: "1".into(),
            timestamp: "12-30 13:20:02.111".into(),
            level: "D".into(),
            tag: "MyTag".into(),
            pid: Some("1234".into()),
            message: "hello".into(),
            is_crash: false,
        };
        assert!(entry_matches(&by_pid, Some("com.example.app"), &pids, None, false));

        let by_pkg = LogcatEntry {
            id: "2".into(),
            timestamp: "12-30 13:20:02.222".into(),
            level: "E".into(),
            tag: "AndroidRuntime".into(),
            pid: Some("9999".into()),
            message: "Process: com.example.app, PID: 1234".into(),
            is_crash: true,
        };
        assert!(entry_matches(&by_pkg, Some("com.example.app"), &pids, None, true));
        assert!(!entry_matches(&by_pid, Some("com.example.app"), &pids, None, true));
    }
}
