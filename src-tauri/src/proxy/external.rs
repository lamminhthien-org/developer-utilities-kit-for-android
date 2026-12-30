use std::collections::{HashMap, VecDeque};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use chrono::Utc;
use serde::Deserialize;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::{watch, Mutex};
use uuid::Uuid;

use crate::adb::client::{run_adb, run_adb_shell};
use crate::models::{CommandResult, ExternalProxyTools, ProxyCaptureEntry};

const MAX_CAPTURED_ENTRIES: usize = 1000;

const MITM_ADDON_SCRIPT: &str = r#"
import json
from mitmproxy import http

MAX_BODY = 65536

def _safe_text(raw):
    if not raw:
        return None, False
    truncated = len(raw) > MAX_BODY
    data = raw[:MAX_BODY]
    return data.decode("utf-8", errors="replace"), truncated

def _emit(payload):
    print("DROIDDECK_FLOW:" + json.dumps(payload), flush=True)

def response(flow: http.HTTPFlow):
    try:
        req = flow.request
        resp = flow.response
        req_body, req_trunc = _safe_text(req.raw_content)
        resp_body, resp_trunc = _safe_text(resp.content if resp else None)
        dur_ms = None
        if resp and resp.timestamp_end and req.timestamp_start:
            dur_ms = max(0, int((resp.timestamp_end - req.timestamp_start) * 1000))
        _emit({
            "protocol": req.scheme or "https",
            "method": req.method or "GET",
            "host": req.pretty_host or req.host or "unknown",
            "port": int(req.port or (443 if req.scheme == "https" else 80)),
            "path": req.path or "/",
            "url": req.pretty_url or "",
            "status": int(resp.status_code) if resp else None,
            "durationMs": dur_ms,
            "bytesSent": len(req.raw_content or b""),
            "bytesReceived": len(resp.raw_content or b"") if resp else 0,
            "contentType": resp.headers.get("content-type") if resp else None,
            "encrypted": False,
            "error": None,
            "requestHeaders": {k.lower(): v for k, v in req.headers.items()},
            "responseHeaders": {k.lower(): v for k, v in resp.headers.items()} if resp else {},
            "requestBodyPreview": req_body,
            "responseBodyPreview": resp_body,
            "bodyTruncated": bool(req_trunc or resp_trunc),
        })
    except Exception:
        pass

def error(flow: http.HTTPFlow):
    try:
        req = flow.request
        msg = flow.error.msg if flow.error else "Connection or TLS error"
        _emit({
            "protocol": req.scheme or "https",
            "method": req.method or "GET",
            "host": req.pretty_host or req.host or "unknown",
            "port": int(req.port or (443 if req.scheme == "https" else 80)),
            "path": req.path or "/",
            "url": req.pretty_url or "",
            "status": None,
            "durationMs": None,
            "bytesSent": len(req.raw_content or b""),
            "bytesReceived": 0,
            "contentType": None,
            "encrypted": False,
            "error": msg,
            "requestHeaders": {k.lower(): v for k, v in req.headers.items()},
            "responseHeaders": {},
            "requestBodyPreview": None,
            "responseBodyPreview": None,
            "bodyTruncated": False,
        })
    except Exception:
        pass
"#;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MitmFlowPayload {
    protocol: String,
    method: String,
    host: String,
    port: u16,
    path: String,
    url: String,
    status: Option<u16>,
    duration_ms: Option<u64>,
    bytes_sent: u64,
    bytes_received: u64,
    content_type: Option<String>,
    #[serde(default)]
    encrypted: bool,
    #[serde(default)]
    error: Option<String>,
    request_headers: HashMap<String, String>,
    response_headers: HashMap<String, String>,
    request_body_preview: Option<String>,
    response_body_preview: Option<String>,
    body_truncated: bool,
}

pub fn find_mitmdump_binary() -> Option<String> {
    let candidates = [
        "/opt/homebrew/bin/mitmdump",
        "/usr/local/bin/mitmdump",
        "/usr/bin/mitmdump",
    ];
    for c in candidates {
        if Path::new(c).exists() {
            return Some(c.to_string());
        }
    }
    if let Ok(output) = std::process::Command::new("which")
        .arg("mitmdump")
        .output()
    {
        if output.status.success() {
            let p = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !p.is_empty() {
                return Some(p);
            }
        }
    }
    None
}

pub fn find_mitmproxy_cert() -> Option<String> {
    let home = dirs::home_dir()?;
    let pem = home.join(".mitmproxy").join("mitmproxy-ca-cert.pem");
    if pem.exists() {
        return Some(pem.to_string_lossy().into_owned());
    }
    let cer = home.join(".mitmproxy").join("mitmproxy-ca-cert.cer");
    if cer.exists() {
        return Some(cer.to_string_lossy().into_owned());
    }
    None
}

pub async fn detect_external_proxy_tools(
    mitm_port_slot: Arc<Mutex<Option<u16>>>,
) -> ExternalProxyTools {
    let mitmdump_path = find_mitmdump_binary();
    let mitmproxy_cert_path = find_mitmproxy_cert();
    let proxyman_installed = Path::new("/Applications/Proxyman.app").exists();
    let charles_installed = Path::new("/Applications/Charles.app").exists();
    let mitm_port = *mitm_port_slot.lock().await;

    ExternalProxyTools {
        mitmproxy_installed: mitmdump_path.is_some(),
        mitmdump_path,
        mitmproxy_cert_path,
        proxyman_installed,
        charles_installed,
        mitmproxy_running: mitm_port.is_some(),
        mitmproxy_port: mitm_port,
    }
}

pub fn parse_mitm_flow_line(line: &str) -> Option<ProxyCaptureEntry> {
    let json_str = line.strip_prefix("DROIDDECK_FLOW:")?;
    let payload: MitmFlowPayload = serde_json::from_str(json_str).ok()?;
    Some(ProxyCaptureEntry {
        id: Uuid::new_v4().to_string(),
        timestamp: Utc::now().to_rfc3339(),
        protocol: payload.protocol,
        method: payload.method,
        host: payload.host,
        port: payload.port,
        path: payload.path,
        url: payload.url,
        status: payload.status,
        duration_ms: payload.duration_ms,
        bytes_sent: payload.bytes_sent,
        bytes_received: payload.bytes_received,
        content_type: payload.content_type,
        encrypted: payload.encrypted,
        error: payload.error,
        request_headers: payload.request_headers,
        response_headers: payload.response_headers,
        request_body_preview: payload.request_body_preview,
        response_body_preview: payload.response_body_preview,
        body_truncated: payload.body_truncated,
    })
}

pub async fn push_ca_cert_to_device(
    adb_bin: &str,
    serial: &str,
    cert_path: &str,
) -> Result<CommandResult, String> {
    let path = PathBuf::from(cert_path.trim());
    if !path.exists() {
        return Err(format!("Certificate file not found: {}", path.display()));
    }
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid certificate filename".to_string())?;
    let remote_path = format!("/sdcard/Download/{file_name}");

    let push_res = run_adb(adb_bin, &["-s", serial, "push", cert_path, &remote_path]).await?;
    if !push_res.success {
        return Ok(push_res);
    }

    // Open Android's certificate install prompt (with fallback to Security settings)
    let install_intent = run_adb_shell(adb_bin, serial, "am start -a android.credentials.INSTALL")
        .await
        .ok();
    let opened_installer = install_intent.as_ref().is_some_and(|r| r.success);
    if !opened_installer {
        let _ = run_adb_shell(
            adb_bin,
            serial,
            "am start -a android.settings.SECURITY_SETTINGS",
        )
        .await;
    }

    Ok(CommandResult {
        success: true,
        message: format!(
            "Pushed {file_name} to {remote_path}. Confirm CA certificate installation on the device."
        ),
        stdout: push_res.stdout,
        stderr: push_res.stderr,
    })
}

pub async fn start_mitmproxy_capture(
    app: AppHandle,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
    stop_slot: Arc<Mutex<Option<watch::Sender<bool>>>>,
    port_slot: Arc<Mutex<Option<u16>>>,
    port: u16,
) -> Result<ExternalProxyTools, String> {
    stop_mitmproxy_capture(stop_slot.clone(), port_slot.clone()).await?;

    let mitmdump_bin = find_mitmdump_binary().ok_or_else(|| {
        "mitmdump not found. Install it with: brew install mitmproxy".to_string()
    })?;

    // Fail fast if another process (e.g. an orphaned mitmdump or the built-in proxy) already holds this port.
    if let Err(err) = TcpListener::bind(("0.0.0.0", port)) {
        return Err(format!(
            "Port {port} is already in use ({err}). Stop the conflicting proxy or choose another port."
        ));
    }

    let addon_path = std::env::temp_dir().join("droiddeck_mitm_addon.py");
    std::fs::write(&addon_path, MITM_ADDON_SCRIPT)
        .map_err(|e| format!("Failed to write mitmproxy addon: {e}"))?;

    let mut child = Command::new(&mitmdump_bin)
        .args([
            "-p",
            &port.to_string(),
            "--set",
            "flow_detail=0",
            "--set",
            "termlog_verbosity=error",
            "-s",
            addon_path.to_str().unwrap_or("droiddeck_mitm_addon.py"),
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| format!("Failed to start mitmdump: {e}"))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to capture mitmdump stdout".to_string())?;
    let stderr = child.stderr.take();

    let stderr_tail = Arc::new(Mutex::new(VecDeque::<String>::with_capacity(20)));
    if let Some(stderr_pipe) = stderr {
        let tail = stderr_tail.clone();
        tokio::spawn(async move {
            let mut err_lines = BufReader::new(stderr_pipe).lines();
            while let Ok(Some(line)) = err_lines.next_line().await {
                let mut guard = tail.lock().await;
                if guard.len() >= 20 {
                    guard.pop_front();
                }
                guard.push_back(line);
            }
        });
    }

    // Give mitmdump a brief moment to fail if port binding or addon loading fails.
    tokio::time::sleep(Duration::from_millis(350)).await;
    if let Ok(Some(exit_status)) = child.try_wait() {
        let tail = stderr_tail.lock().await;
        let detail = tail.iter().cloned().collect::<Vec<_>>().join(" | ");
        let _ = child.wait().await;
        return Err(if detail.is_empty() {
            format!("mitmdump exited immediately ({exit_status}).")
        } else {
            format!("mitmdump failed to start ({exit_status}): {detail}")
        });
    }

    let (stop_tx, mut stop_rx) = watch::channel(false);
    *stop_slot.lock().await = Some(stop_tx);
    *port_slot.lock().await = Some(port);

    let port_slot_task = port_slot.clone();
    let stop_slot_task = stop_slot.clone();
    tokio::spawn(async move {
        let mut lines = BufReader::new(stdout).lines();
        loop {
            tokio::select! {
                _ = stop_rx.changed() => {
                    if *stop_rx.borrow() {
                        let _ = child.kill().await;
                        let _ = child.wait().await;
                        break;
                    }
                }
                line_res = lines.next_line() => {
                    match line_res {
                        Ok(Some(line)) => {
                            if let Some(entry) = parse_mitm_flow_line(&line) {
                                {
                                    let mut guard = entries.lock().await;
                                    if guard.len() >= MAX_CAPTURED_ENTRIES {
                                        guard.pop_front();
                                    }
                                    guard.push_back(entry.clone());
                                }
                                let _ = app.emit("proxy-entry-event", &entry);
                            }
                        }
                        _ => {
                            let _ = child.kill().await;
                            let _ = child.wait().await;
                            break;
                        }
                    }
                }
            }
        }
        *port_slot_task.lock().await = None;
        *stop_slot_task.lock().await = None;
    });

    Ok(detect_external_proxy_tools(port_slot).await)
}

pub async fn stop_mitmproxy_capture(
    stop_slot: Arc<Mutex<Option<watch::Sender<bool>>>>,
    port_slot: Arc<Mutex<Option<u16>>>,
) -> Result<(), String> {
    if let Some(tx) = stop_slot.lock().await.take() {
        let _ = tx.send(true);
    }
    *port_slot.lock().await = None;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_mitm_flow_json_line() {
        let line = r#"DROIDDECK_FLOW:{"protocol":"https","method":"GET","host":"api.example.com","port":443,"path":"/v1/me","url":"https://api.example.com/v1/me","status":200,"durationMs":124,"bytesSent":0,"bytesReceived":42,"contentType":"application/json","requestHeaders":{"accept":"application/json"},"responseHeaders":{"content-type":"application/json"},"requestBodyPreview":null,"responseBodyPreview":"{\"ok\":true}","bodyTruncated":false}"#;
        let entry = parse_mitm_flow_line(line).unwrap();
        assert_eq!(entry.protocol, "https");
        assert_eq!(entry.method, "GET");
        assert_eq!(entry.host, "api.example.com");
        assert_eq!(entry.status, Some(200));
        assert_eq!(entry.duration_ms, Some(124));
        assert!(!entry.encrypted);
        assert_eq!(entry.response_body_preview.as_deref(), Some("{\"ok\":true}"));
    }

    #[test]
    fn parses_mitm_error_flow_line() {
        let line = r#"DROIDDECK_FLOW:{"protocol":"https","method":"GET","host":"api.example.com","port":443,"path":"/v1/fail","url":"https://api.example.com/v1/fail","status":null,"durationMs":null,"bytesSent":0,"bytesReceived":0,"contentType":null,"encrypted":false,"error":"Client TLS handshake failed","requestHeaders":{},"responseHeaders":{},"requestBodyPreview":null,"responseBodyPreview":null,"bodyTruncated":false}"#;
        let entry = parse_mitm_flow_line(line).unwrap();
        assert_eq!(entry.status, None);
        assert_eq!(entry.error.as_deref(), Some("Client TLS handshake failed"));
    }

    #[test]
    fn ignores_non_flow_lines() {
        assert!(parse_mitm_flow_line("127.0.0.1:12345: GET https://example.com").is_none());
    }
}
