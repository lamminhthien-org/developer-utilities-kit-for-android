use crate::adb::client::run_adb;
use crate::models::{AppState, CommandResult, MetroStatus, RnLogEntry, RnNetworkEntry};
use once_cell::sync::Lazy;
use regex::Regex;
use std::process::Stdio;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpStream;
use tokio::process::Command;
use tokio::sync::watch;
use uuid::Uuid;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const RN_TAGS: &[&str] = &[
    "ReactNative",
    "ReactNativeJS",
    "OkHttp",
    "Hermes",
    "Flipper",
    "Metro",
    "AndroidRuntime",
];

static LOGCAT_TIME_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+([VDIWEFS])/([^\s(]+)\(\s*(\d+)\):\s*(.*)$")
        .expect("valid logcat regex")
});

static OKHTTP_REQ_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"^-->\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(https?://\S+)")
        .expect("valid okhttp request regex")
});

static OKHTTP_RES_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"^<--\s+(\d{3})(?:\s+[^(]+?)?\s+(https?://\S+?)(?:\s+\((\d+)ms\b|\s*$)")
        .expect("valid okhttp response regex")
});

static GENERIC_HTTP_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(https?://[^\s\x22'`)]+)")
        .expect("valid generic http regex")
});

static STATUS_CODE_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"\b([1-5]\d{2})\b").expect("valid status code regex")
});

static DURATION_MS_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(\d+)\s*ms\b").expect("valid duration regex")
});

/// Parses a single `adb logcat -v time` line into an `RnLogEntry`.
pub fn parse_logcat_line(line: &str) -> Option<RnLogEntry> {
    let trimmed = line.trim_end();
    let caps = LOGCAT_TIME_RE.captures(trimmed)?;
    let timestamp = caps.get(1)?.as_str().to_string();
    let level = caps.get(2)?.as_str().to_string();
    let tag = caps.get(3)?.as_str().trim().to_string();
    let pid = caps.get(4).map(|m| m.as_str().to_string());
    let message = caps.get(5).map(|m| m.as_str().to_string()).unwrap_or_default();

    Some(RnLogEntry {
        id: Uuid::new_v4().to_string(),
        timestamp,
        level,
        tag,
        pid,
        message,
    })
}

/// Extracts structured HTTP/network entries from `OkHttp` or `ReactNativeJS` log lines.
pub fn parse_network_from_log(entry: &RnLogEntry) -> Option<RnNetworkEntry> {
    let tag_lower = entry.tag.to_ascii_lowercase();
    let msg = entry.message.trim();

    if tag_lower.contains("okhttp") {
        if let Some(caps) = OKHTTP_REQ_RE.captures(msg) {
            return Some(RnNetworkEntry {
                id: Uuid::new_v4().to_string(),
                timestamp: entry.timestamp.clone(),
                method: caps[1].to_string(),
                url: caps[2].to_string(),
                status: None,
                duration_ms: None,
                source: "OkHttp".to_string(),
                detail: Some(msg.to_string()),
            });
        }
        if let Some(caps) = OKHTTP_RES_RE.captures(msg) {
            let status = caps.get(1).and_then(|m| m.as_str().parse::<u16>().ok());
            let url = caps[2].to_string();
            let duration_ms = caps.get(3).and_then(|m| m.as_str().parse::<u64>().ok());
            return Some(RnNetworkEntry {
                id: Uuid::new_v4().to_string(),
                timestamp: entry.timestamp.clone(),
                method: "HTTP".to_string(),
                url,
                status,
                duration_ms,
                source: "OkHttp".to_string(),
                detail: Some(msg.to_string()),
            });
        }
        return None;
    }

    if tag_lower.contains("reactnativejs") {
        if let Some(caps) = GENERIC_HTTP_RE.captures(msg) {
            let method = caps[1].to_string();
            let url = caps[2].to_string();
            let status = STATUS_CODE_RE
                .captures(msg)
                .and_then(|c| c[1].parse::<u16>().ok());
            let duration_ms = DURATION_MS_RE
                .captures(msg)
                .and_then(|c| c[1].parse::<u64>().ok());
            return Some(RnNetworkEntry {
                id: Uuid::new_v4().to_string(),
                timestamp: entry.timestamp.clone(),
                method,
                url,
                status,
                duration_ms,
                source: "ReactNativeJS".to_string(),
                detail: Some(msg.to_string()),
            });
        }
    }

    None
}

fn matches_filter(entry: &RnLogEntry, custom_filter: Option<&str>) -> bool {
    if let Some(filter) = custom_filter.map(str::trim).filter(|f| !f.is_empty()) {
        let needle = filter.to_ascii_lowercase();
        return entry.tag.to_ascii_lowercase().contains(&needle)
            || entry.message.to_ascii_lowercase().contains(&needle);
    }

    let tag_lower = entry.tag.to_ascii_lowercase();
    RN_TAGS
        .iter()
        .any(|t| tag_lower.contains(&t.to_ascii_lowercase()))
}

/// Starts streaming `adb -s <serial> logcat -v time`, emitting `rn-log-event` and `rn-network-event`.
pub async fn start_log_capture(
    app: AppHandle,
    state: &AppState,
    adb_bin: String,
    serial: String,
    filter: Option<String>,
) -> Result<(), String> {
    stop_log_capture(state).await;

    let (stop_tx, mut stop_rx) = watch::channel(false);
    let stop_slot = state.rn_log_stop_tx.clone();
    *stop_slot.lock().await = Some(stop_tx);

    let mut cmd = Command::new(&adb_bin);
    cmd.args(["-s", &serial, "logcat", "-v", "time"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .stdin(Stdio::null());
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            *stop_slot.lock().await = None;
            return Err(format!("Failed to start logcat: {e}"));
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
                            if let Some(entry) = parse_logcat_line(&line) {
                                if matches_filter(&entry, filter.as_deref()) {
                                    if let Some(net) = parse_network_from_log(&entry) {
                                        let _ = app.emit("rn-network-event", net);
                                    }
                                    let _ = app.emit("rn-log-event", entry);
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

/// Stops any active RN logcat capture task.
pub async fn stop_log_capture(state: &AppState) {
    let tx = state.rn_log_stop_tx.lock().await.take();
    if let Some(sender) = tx {
        let _ = sender.send(true);
    }
}

/// Clears the device logcat buffer (`adb logcat -c`).
pub async fn clear_device_logs(adb_bin: &str, serial: &str) -> Result<CommandResult, String> {
    run_adb(adb_bin, &["-s", serial, "logcat", "-c"]).await
}

/// Forwards the Metro bundler port via `adb reverse tcp:<port> tcp:<port>`.
pub async fn setup_metro_reverse(
    adb_bin: &str,
    serial: &str,
    port: u16,
) -> Result<CommandResult, String> {
    let spec = format!("tcp:{port}");
    run_adb(adb_bin, &["-s", serial, "reverse", &spec, &spec]).await
}

/// Probes `http://127.0.0.1:<port>/status` using a raw TCP socket with a 1.5s timeout.
pub async fn probe_metro_status(port: u16) -> Result<MetroStatus, String> {
    let addr = format!("127.0.0.1:{port}");
    let request = format!(
        "GET /status HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
    );

    let result = tokio::time::timeout(Duration::from_millis(1500), async {
        let mut stream = TcpStream::connect(&addr).await?;
        stream.write_all(request.as_bytes()).await?;
        let mut buf = Vec::with_capacity(512);
        stream.read_to_end(&mut buf).await?;
        Ok::<Vec<u8>, std::io::Error>(buf)
    })
    .await;

    match result {
        Ok(Ok(bytes)) => {
            let body = String::from_utf8_lossy(&bytes);
            if body.contains("packager-status:running") {
                Ok(MetroStatus {
                    port,
                    running: true,
                    message: format!("Metro is running on port {port}"),
                })
            } else {
                Ok(MetroStatus {
                    port,
                    running: false,
                    message: format!("Port {port} responded, but not as Metro packager"),
                })
            }
        }
        Ok(Err(e)) => Ok(MetroStatus {
            port,
            running: false,
            message: format!("Metro is not running on port {port}: {e}"),
        }),
        Err(_) => Ok(MetroStatus {
            port,
            running: false,
            message: format!("Timed out connecting to Metro on port {port}"),
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_logcat_line() {
        let line = "12-30 05:54:01.123 I/ReactNativeJS( 1234): Running \"App\" with {\"rootTag\":1}";
        let entry = parse_logcat_line(line).expect("should parse valid logcat line");
        assert_eq!(entry.timestamp, "12-30 05:54:01.123");
        assert_eq!(entry.level, "I");
        assert_eq!(entry.tag, "ReactNativeJS");
        assert_eq!(entry.pid.as_deref(), Some("1234"));
        assert_eq!(entry.message, "Running \"App\" with {\"rootTag\":1}");

        assert!(parse_logcat_line("--------- beginning of main").is_none());
        assert!(parse_logcat_line("").is_none());
    }

    #[test]
    fn test_parse_network_from_log_okhttp() {
        let req_entry = RnLogEntry {
            id: "1".into(),
            timestamp: "12-30 05:54:01.100".into(),
            level: "I".into(),
            tag: "okhttp.OkHttpClient".into(),
            pid: Some("99".into()),
            message: "--> GET https://api.example.com/v1/users http/1.1".into(),
        };
        let req = parse_network_from_log(&req_entry).expect("should parse OkHttp request");
        assert_eq!(req.method, "GET");
        assert_eq!(req.url, "https://api.example.com/v1/users");
        assert_eq!(req.status, None);
        assert_eq!(req.duration_ms, None);
        assert_eq!(req.source, "OkHttp");

        let res_entry = RnLogEntry {
            id: "2".into(),
            timestamp: "12-30 05:54:01.250".into(),
            level: "I".into(),
            tag: "OkHttp".into(),
            pid: Some("99".into()),
            message: "<-- 200 OK https://api.example.com/v1/users (123ms, 456-byte body)".into(),
        };
        let res = parse_network_from_log(&res_entry).expect("should parse OkHttp response");
        assert_eq!(res.status, Some(200));
        assert_eq!(res.url, "https://api.example.com/v1/users");
        assert_eq!(res.duration_ms, Some(123));
        assert_eq!(res.source, "OkHttp");
    }

    #[test]
    fn test_parse_network_from_log_rnjs() {
        let entry = RnLogEntry {
            id: "3".into(),
            timestamp: "12-30 05:54:02.000".into(),
            level: "D".into(),
            tag: "ReactNativeJS".into(),
            pid: Some("42".into()),
            message: "[fetch] POST https://api.example.com/login 201 87ms".into(),
        };
        let net = parse_network_from_log(&entry).expect("should parse RNJS network log");
        assert_eq!(net.method, "POST");
        assert_eq!(net.url, "https://api.example.com/login");
        assert_eq!(net.status, Some(201));
        assert_eq!(net.duration_ms, Some(87));
        assert_eq!(net.source, "ReactNativeJS");
    }
}
