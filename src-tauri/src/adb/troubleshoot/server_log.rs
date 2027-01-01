use crate::adb::client::run_adb;
use crate::models::CommandResult;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::Duration;
use tokio::net::TcpStream;
use tokio::time::timeout;

/// Attempts to locate the active ADB server log file on the current OS.
pub fn find_adb_log_path() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    #[cfg(unix)]
    {
        let uid = unsafe { libc_geteuid() };
        let log_name = format!("adb.{uid}.log");
        if let Ok(tmpdir) = std::env::var("TMPDIR") {
            candidates.push(PathBuf::from(tmpdir).join(&log_name));
        }
        candidates.push(PathBuf::from("/tmp").join(&log_name));

        // On macOS, the adb server may have been started from a shell with a
        // different TMPDIR (e.g. /var/folders/.../T/adb.<uid>.log).
        #[cfg(target_os = "macos")]
        {
            if let Ok(out) = std::process::Command::new("getconf")
                .arg("DARWIN_USER_TEMP_DIR")
                .output()
            {
                if out.status.success() {
                    let dir = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !dir.is_empty() {
                        candidates.push(PathBuf::from(dir).join(&log_name));
                    }
                }
            }
        }
    }

    #[cfg(windows)]
    {
        if let Ok(temp) = std::env::var("TEMP") {
            candidates.push(PathBuf::from(temp).join("adb.log"));
        }
        if let Ok(tmp) = std::env::var("TMP") {
            candidates.push(PathBuf::from(tmp).join("adb.log"));
        }
    }

    candidates
        .into_iter()
        .find(|p| p.is_file())
}

#[cfg(unix)]
unsafe fn libc_geteuid() -> u32 {
    extern "C" {
        fn geteuid() -> u32;
    }
    geteuid()
}

/// Reads the last `max_lines` lines of the ADB server log file if present.
pub fn read_adb_log_tail(max_lines: usize) -> (Option<String>, Vec<String>) {
    let Some(path) = find_adb_log_path() else {
        return (None, Vec::new());
    };
    let path_str = path.display().to_string();
    let Ok(contents) = std::fs::read_to_string(&path) else {
        return (Some(path_str), Vec::new());
    };
    let lines: Vec<String> = contents.lines().map(|l| l.to_string()).collect();
    let start = lines.len().saturating_sub(max_lines);
    (Some(path_str), lines[start..].to_vec())
}

/// Filters recent ADB server log lines for notable connectivity / pairing errors.
pub fn extract_recent_errors(lines: &[String]) -> Vec<String> {
    let mut errors = Vec::new();
    for line in lines.iter().rev() {
        let lower = line.to_ascii_lowercase();
        let is_relevant = lower.contains("no route to host")
            || lower.contains("failed to connect")
            || lower.contains("connection refused")
            || lower.contains("pairing_client")
            || lower.contains("certificate_unknown")
            || lower.contains("protocol fault")
            || lower.contains("unable to start pairingclient");
        if is_relevant {
            errors.push(line.clone());
            if errors.len() >= 10 {
                break;
            }
        }
    }
    errors.reverse();
    errors
}

/// Enriches a failed `adb pair` / `adb connect` `CommandResult` with the real
/// underlying error from the ADB server log when `adb` hides it behind a
/// `protocol fault` message.
pub fn enrich_adb_error(res: &mut CommandResult) {
    let combined = format!("{}\n{}", res.stdout, res.stderr).to_ascii_lowercase();
    if !combined.contains("protocol fault") && !combined.contains("undefined error: 0") {
        return;
    }

    let (_, tail) = read_adb_log_tail(40);
    let recent = extract_recent_errors(&tail);
    let has_no_route = recent
        .iter()
        .any(|l| l.to_ascii_lowercase().contains("no route to host"));

    if has_no_route {
        let extra = "Root cause from ADB server log: 'No route to host' (often caused by a stale ADB server or macOS Local Network privacy blocking the process that spawned adb). Try restarting the ADB server via Troubleshoot.";
        if !res.message.contains("No route to host") {
            res.message = format!("{}\n{}", res.message, extra);
        }
        if !res.stderr.contains("No route to host") {
            res.stderr = if res.stderr.is_empty() {
                extra.to_string()
            } else {
                format!("{}\n{}", res.stderr, extra)
            };
        }
    } else if let Some(last) = recent.last() {
        let extra = format!("ADB server log detail: {last}");
        if !res.message.contains(last) {
            res.message = format!("{}\n{}", res.message, extra);
        }
    }
}

/// Restarts the ADB daemon (`adb kill-server` then `adb start-server`).
pub async fn restart_adb_server(adb_bin: &str) -> Result<CommandResult, String> {
    let kill_res = run_adb(adb_bin, &["kill-server"]).await?;
    tokio::time::sleep(Duration::from_millis(350)).await;
    let start_res = run_adb(adb_bin, &["start-server"]).await?;

    let mut stdout_parts = Vec::new();
    if !kill_res.stdout.is_empty() {
        stdout_parts.push(format!("kill-server: {}", kill_res.stdout));
    }
    if !start_res.stdout.is_empty() {
        stdout_parts.push(format!("start-server: {}", start_res.stdout));
    }

    let mut stderr_parts = Vec::new();
    if !kill_res.stderr.is_empty() {
        stderr_parts.push(format!("kill-server: {}", kill_res.stderr));
    }
    if !start_res.stderr.is_empty() {
        stderr_parts.push(format!("start-server: {}", start_res.stderr));
    }

    let success = start_res.success;
    let message = if success {
        "ADB server restarted successfully.".to_string()
    } else if !start_res.message.is_empty() {
        format!("Failed to restart ADB server: {}", start_res.message)
    } else {
        "Failed to restart ADB server.".to_string()
    };

    Ok(CommandResult {
        success,
        message,
        stdout: stdout_parts.join("\n"),
        stderr: stderr_parts.join("\n"),
    })
}

/// Switches a USB-connected device to TCP/IP mode on the specified port (default 5555).
pub async fn reset_usb_tcpip(
    adb_bin: &str,
    serial: &str,
    port: u16,
) -> Result<CommandResult, String> {
    let port_str = port.to_string();
    run_adb(adb_bin, &["-s", serial, "tcpip", &port_str]).await
}

/// Probes TCP reachability for a `host:port` target string.
pub async fn probe_tcp_target(target: &str) -> Result<(), String> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Err("Empty target address".to_string());
    }

    let connect_fut = async {
        if let Ok(addr) = trimmed.parse::<SocketAddr>() {
            TcpStream::connect(addr).await
        } else {
            TcpStream::connect(trimmed).await
        }
    };

    match timeout(Duration::from_millis(2500), connect_fut).await {
        Ok(Ok(_stream)) => Ok(()),
        Ok(Err(e)) => Err(e.to_string()),
        Err(_) => Err("Connection timed out after 2.5s".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_recent_errors() {
        let lines = vec![
            "12-31 00:10:00 info normal log".to_string(),
            "12-31 00:13:12 W adb : network.cpp:149 failed to connect to '192.168.100.99:33073': No route to host".to_string(),
            "12-31 00:13:12 E adb : pairing_client.cpp:119 Unable to start PairingClient connection".to_string(),
            "12-31 00:13:13 I adb : transport ok".to_string(),
        ];
        let errors = extract_recent_errors(&lines);
        assert_eq!(errors.len(), 2);
        assert!(errors[0].contains("No route to host"));
        assert!(errors[1].contains("Unable to start PairingClient"));
    }

    #[test]
    fn test_enrich_adb_error_skips_unrelated() {
        let mut res = CommandResult {
            success: false,
            message: "Wrong password".to_string(),
            stdout: String::new(),
            stderr: "Failed: Wrong password".to_string(),
        };
        enrich_adb_error(&mut res);
        assert_eq!(res.message, "Wrong password");
    }
}
