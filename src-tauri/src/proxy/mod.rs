pub mod external;

use std::collections::{HashMap, VecDeque};
use std::net::UdpSocket;
use std::sync::Arc;
use std::time::{Duration, Instant};

use chrono::Utc;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{watch, Mutex};
use uuid::Uuid;

use crate::models::{ProxyCaptureEntry, ProxyStatus};

const MAX_CAPTURED_ENTRIES: usize = 1000;
const MAX_BODY_PREVIEW_BYTES: usize = 64 * 1024;
const MAX_HEADER_BYTES: usize = 64 * 1024;

pub struct ProxyRuntime {
    pub port: u16,
    pub bind_addr: String,
    pub lan_ip: String,
    pub started_at: String,
    pub stop_tx: watch::Sender<bool>,
}

pub fn detect_lan_ip() -> String {
    let socket = UdpSocket::bind("0.0.0.0:0");
    if let Ok(sock) = socket {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = sock.local_addr() {
                let ip = addr.ip();
                if !ip.is_loopback() && !ip.is_unspecified() {
                    return ip.to_string();
                }
            }
        }
    }
    "127.0.0.1".to_string()
}

pub fn truncate_utf8(bytes: &[u8], max_bytes: usize) -> (String, bool) {
    let truncated = bytes.len() > max_bytes;
    let slice = if truncated { &bytes[..max_bytes] } else { bytes };
    let text = String::from_utf8_lossy(slice).into_owned();
    (text, truncated)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedRequestHead {
    pub method: String,
    pub target: String,
    pub version: String,
    pub host: String,
    pub port: u16,
    pub path: String,
    pub headers: HashMap<String, String>,
    pub content_length: Option<usize>,
    pub is_connect: bool,
}

pub fn parse_host_port(raw: &str, default_port: u16) -> (String, u16) {
    let trimmed = raw.trim();
    if let Some(rest) = trimmed.strip_prefix('[') {
        if let Some(end) = rest.find(']') {
            let host = &rest[..end];
            let port = rest[end + 1..]
                .strip_prefix(':')
                .and_then(|p| p.parse::<u16>().ok())
                .unwrap_or(default_port);
            return (host.to_string(), port);
        }
    }
    if let Some((h, p)) = trimmed.rsplit_once(':') {
        if let Ok(port) = p.parse::<u16>() {
            return (h.to_string(), port);
        }
    }
    (trimmed.to_string(), default_port)
}

pub fn parse_request_head(raw: &str) -> Result<ParsedRequestHead, String> {
    let mut lines = raw.split("\r\n");
    let request_line = lines
        .next()
        .ok_or_else(|| "Empty HTTP request".to_string())?;
    let mut parts = request_line.split_whitespace();
    let method = parts
        .next()
        .ok_or_else(|| "Missing HTTP method".to_string())?
        .to_uppercase();
    let target = parts
        .next()
        .ok_or_else(|| "Missing request target".to_string())?
        .to_string();
    let version = parts.next().unwrap_or("HTTP/1.1").to_string();

    let mut headers = HashMap::new();
    let mut content_length = None;
    for line in lines {
        if line.is_empty() {
            break;
        }
        if let Some((name, val)) = line.split_once(':') {
            let key = name.trim().to_ascii_lowercase();
            let value = val.trim().to_string();
            if key == "content-length" {
                content_length = value.parse::<usize>().ok();
            }
            headers.insert(key, value);
        }
    }

    let is_connect = method == "CONNECT";
    let (host, port, path) = if is_connect {
        let (h, p) = parse_host_port(&target, 443);
        (h, p, String::new())
    } else if let Some(after_scheme) = target
        .strip_prefix("http://")
        .or_else(|| target.strip_prefix("https://"))
    {
        let (authority, path_part) = match after_scheme.find('/') {
            Some(idx) => (&after_scheme[..idx], &after_scheme[idx..]),
            None => (after_scheme, "/"),
        };
        let default_port = if target.starts_with("https://") {
            443
        } else {
            80
        };
        let (h, p) = parse_host_port(authority, default_port);
        (h, p, path_part.to_string())
    } else {
        let host_hdr = headers
            .get("host")
            .cloned()
            .unwrap_or_else(|| "unknown".to_string());
        let (h, p) = parse_host_port(&host_hdr, 80);
        let pth = if target.starts_with('/') {
            target.clone()
        } else {
            format!("/{target}")
        };
        (h, p, pth)
    };

    Ok(ParsedRequestHead {
        method,
        target,
        version,
        host,
        port,
        path,
        headers,
        content_length,
        is_connect,
    })
}

pub fn parse_response_head(raw: &str) -> (Option<u16>, HashMap<String, String>, Option<usize>) {
    let mut lines = raw.split("\r\n");
    let status_line = lines.next().unwrap_or("");
    let status = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse::<u16>().ok());

    let mut headers = HashMap::new();
    let mut content_length = None;
    for line in lines {
        if line.is_empty() {
            break;
        }
        if let Some((name, val)) = line.split_once(':') {
            let key = name.trim().to_ascii_lowercase();
            let value = val.trim().to_string();
            if key == "content-length" {
                content_length = value.parse::<usize>().ok();
            }
            headers.insert(key, value);
        }
    }
    (status, headers, content_length)
}

fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n").map(|i| i + 4)
}

async fn read_head_bytes(stream: &mut TcpStream) -> Result<(Vec<u8>, Vec<u8>), String> {
    let mut buf = Vec::with_capacity(4096);
    let mut tmp = [0u8; 4096];
    loop {
        let n = stream
            .read(&mut tmp)
            .await
            .map_err(|e| format!("Read error: {e}"))?;
        if n == 0 {
            if buf.is_empty() {
                return Err("EOF".to_string());
            }
            return Ok((buf, Vec::new()));
        }
        buf.extend_from_slice(&tmp[..n]);
        if let Some(end) = find_header_end(&buf) {
            let leftover = buf.split_off(end);
            return Ok((buf, leftover));
        }
        if buf.len() > MAX_HEADER_BYTES {
            return Err("HTTP headers exceeded limit".to_string());
        }
    }
}

async fn record_and_emit(
    app: Option<&AppHandle>,
    entries: &Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
    entry: ProxyCaptureEntry,
) {
    {
        let mut guard = entries.lock().await;
        if let Some(existing) = guard.iter_mut().find(|e| e.id == entry.id) {
            *existing = entry.clone();
        } else {
            if guard.len() >= MAX_CAPTURED_ENTRIES {
                guard.pop_front();
            }
            guard.push_back(entry.clone());
        }
    }
    if let Some(handle) = app {
        let _ = handle.emit("proxy-entry-event", &entry);
    }
}

fn format_upstream_request(head: &ParsedRequestHead) -> Vec<u8> {
    let mut out = format!("{} {} {}\r\n", head.method, head.path, head.version);
    let mut has_host = false;
    for (k, v) in &head.headers {
        if k == "proxy-connection" || k == "proxy-authorization" {
            continue;
        }
        if k == "connection" {
            continue;
        }
        if k == "host" {
            has_host = true;
        }
        out.push_str(&format!("{k}: {v}\r\n"));
    }
    if !has_host {
        if head.port == 80 {
            out.push_str(&format!("host: {}\r\n", head.host));
        } else {
            out.push_str(&format!("host: {}:{}\r\n", head.host, head.port));
        }
    }
    out.push_str("connection: close\r\n\r\n");
    out.into_bytes()
}

async fn handle_connect_tunnel(
    mut client: TcpStream,
    head: ParsedRequestHead,
    app: Option<AppHandle>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
) {
    let id = Uuid::new_v4().to_string();
    let started_at = Utc::now().to_rfc3339();
    let start_instant = Instant::now();
    let upstream_addr = format!("{}:{}", head.host, head.port);
    let display_url = if head.port == 443 {
        format!("https://{}", head.host)
    } else {
        format!("https://{}:{}", head.host, head.port)
    };

    let mut entry = ProxyCaptureEntry {
        id,
        timestamp: started_at,
        protocol: "https".to_string(),
        method: "CONNECT".to_string(),
        host: head.host.clone(),
        port: head.port,
        path: String::new(),
        url: display_url,
        status: None,
        duration_ms: None,
        bytes_sent: 0,
        bytes_received: 0,
        content_type: None,
        encrypted: true,
        error: None,
        request_headers: head.headers.clone(),
        response_headers: HashMap::new(),
        request_body_preview: None,
        response_body_preview: None,
        body_truncated: false,
    };

    record_and_emit(app.as_ref(), &entries, entry.clone()).await;

    match tokio::time::timeout(Duration::from_secs(10), TcpStream::connect(&upstream_addr)).await {
        Ok(Ok(mut upstream)) => {
            if client
                .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                .await
                .is_err()
            {
                entry.error = Some("Client closed connection before tunnel ready".to_string());
                entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
                record_and_emit(app.as_ref(), &entries, entry).await;
                return;
            }
            entry.status = Some(200);
            record_and_emit(app.as_ref(), &entries, entry.clone()).await;

            match tokio::io::copy_bidirectional(&mut client, &mut upstream).await {
                Ok((sent, received)) => {
                    entry.bytes_sent = sent;
                    entry.bytes_received = received;
                }
                Err(e) => {
                    entry.error = Some(format!("Tunnel closed: {e}"));
                }
            }
            entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
            record_and_emit(app.as_ref(), &entries, entry).await;
        }
        Ok(Err(e)) => {
            let _ = client
                .write_all(b"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n")
                .await;
            entry.status = Some(502);
            entry.error = Some(format!("Connect failed: {e}"));
            entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
            record_and_emit(app.as_ref(), &entries, entry).await;
        }
        Err(_) => {
            let _ = client
                .write_all(b"HTTP/1.1 504 Gateway Timeout\r\nContent-Length: 0\r\n\r\n")
                .await;
            entry.status = Some(504);
            entry.error = Some("Upstream connection timed out".to_string());
            entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
            record_and_emit(app.as_ref(), &entries, entry).await;
        }
    }
}

async fn handle_http_request(
    mut client: TcpStream,
    head: ParsedRequestHead,
    initial_body: Vec<u8>,
    app: Option<AppHandle>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
) {
    let id = Uuid::new_v4().to_string();
    let started_at = Utc::now().to_rfc3339();
    let start_instant = Instant::now();
    let upstream_addr = format!("{}:{}", head.host, head.port);
    let url = if head.port == 80 {
        format!("http://{}{}", head.host, head.path)
    } else {
        format!("http://{}:{}{}", head.host, head.port, head.path)
    };

    // Read full request body if content-length is declared
    let mut req_body = initial_body;
    if let Some(expected_len) = head.content_length {
        let cap = expected_len.min(4 * 1024 * 1024);
        let mut tmp = [0u8; 8192];
        while req_body.len() < cap {
            let remaining = cap - req_body.len();
            let to_read = remaining.min(tmp.len());
            match client.read(&mut tmp[..to_read]).await {
                Ok(0) => break,
                Ok(n) => req_body.extend_from_slice(&tmp[..n]),
                Err(_) => break,
            }
        }
    }

    let (req_preview, req_truncated) = if req_body.is_empty() {
        (None, false)
    } else {
        let (s, t) = truncate_utf8(&req_body, MAX_BODY_PREVIEW_BYTES);
        (Some(s), t)
    };

    let mut entry = ProxyCaptureEntry {
        id,
        timestamp: started_at,
        protocol: "http".to_string(),
        method: head.method.clone(),
        host: head.host.clone(),
        port: head.port,
        path: head.path.clone(),
        url,
        status: None,
        duration_ms: None,
        bytes_sent: req_body.len() as u64,
        bytes_received: 0,
        content_type: head.headers.get("content-type").cloned(),
        encrypted: false,
        error: None,
        request_headers: head.headers.clone(),
        response_headers: HashMap::new(),
        request_body_preview: req_preview,
        response_body_preview: None,
        body_truncated: req_truncated,
    };

    let mut upstream = match tokio::time::timeout(
        Duration::from_secs(10),
        TcpStream::connect(&upstream_addr),
    )
    .await
    {
        Ok(Ok(stream)) => stream,
        Ok(Err(e)) => {
            let _ = client
                .write_all(b"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n")
                .await;
            entry.status = Some(502);
            entry.error = Some(format!("Connect failed: {e}"));
            entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
            record_and_emit(app.as_ref(), &entries, entry).await;
            return;
        }
        Err(_) => {
            let _ = client
                .write_all(b"HTTP/1.1 504 Gateway Timeout\r\nContent-Length: 0\r\n\r\n")
                .await;
            entry.status = Some(504);
            entry.error = Some("Upstream connection timed out".to_string());
            entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
            record_and_emit(app.as_ref(), &entries, entry).await;
            return;
        }
    };

    let req_head_bytes = format_upstream_request(&head);
    entry.bytes_sent = (req_head_bytes.len() + req_body.len()) as u64;
    if let Err(e) = upstream.write_all(&req_head_bytes).await {
        entry.status = Some(502);
        entry.error = Some(format!("Failed sending request headers: {e}"));
        entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
        record_and_emit(app.as_ref(), &entries, entry).await;
        return;
    }
    if !req_body.is_empty() {
        let _ = upstream.write_all(&req_body).await;
    }

    match read_head_bytes(&mut upstream).await {
        Ok((resp_head_bytes, resp_initial_body)) => {
            let resp_head_str = String::from_utf8_lossy(&resp_head_bytes);
            let (status, resp_headers, _) = parse_response_head(&resp_head_str);
            entry.status = status;
            entry.content_type = resp_headers.get("content-type").cloned();
            entry.response_headers = resp_headers;

            let _ = client.write_all(&resp_head_bytes).await;
            let mut resp_preview_buf = Vec::new();
            let mut total_received = resp_head_bytes.len() as u64;
            let mut resp_truncated = false;

            if !resp_initial_body.is_empty() {
                total_received += resp_initial_body.len() as u64;
                let keep = (MAX_BODY_PREVIEW_BYTES - resp_preview_buf.len())
                    .min(resp_initial_body.len());
                resp_preview_buf.extend_from_slice(&resp_initial_body[..keep]);
                if keep < resp_initial_body.len() {
                    resp_truncated = true;
                }
                let _ = client.write_all(&resp_initial_body).await;
            }

            let mut tmp = [0u8; 8192];
            loop {
                match upstream.read(&mut tmp).await {
                    Ok(0) => break,
                    Ok(n) => {
                        total_received += n as u64;
                        if resp_preview_buf.len() < MAX_BODY_PREVIEW_BYTES {
                            let keep = (MAX_BODY_PREVIEW_BYTES - resp_preview_buf.len()).min(n);
                            resp_preview_buf.extend_from_slice(&tmp[..keep]);
                            if keep < n {
                                resp_truncated = true;
                            }
                        } else {
                            resp_truncated = true;
                        }
                        if client.write_all(&tmp[..n]).await.is_err() {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }

            entry.bytes_received = total_received;
            entry.body_truncated = entry.body_truncated || resp_truncated;
            if !resp_preview_buf.is_empty() {
                entry.response_body_preview =
                    Some(String::from_utf8_lossy(&resp_preview_buf).into_owned());
            }
            entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
            record_and_emit(app.as_ref(), &entries, entry).await;
        }
        Err(e) => {
            entry.status = Some(502);
            entry.error = Some(format!("Failed reading response: {e}"));
            entry.duration_ms = Some(start_instant.elapsed().as_millis() as u64);
            record_and_emit(app.as_ref(), &entries, entry).await;
        }
    }
}

async fn handle_client(
    mut client: TcpStream,
    app: Option<AppHandle>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
) {
    let (head_bytes, leftover) = match read_head_bytes(&mut client).await {
        Ok(res) => res,
        Err(_) => return,
    };

    let head_str = String::from_utf8_lossy(&head_bytes);
    let head = match parse_request_head(&head_str) {
        Ok(h) => h,
        Err(_) => {
            let _ = client
                .write_all(b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n")
                .await;
            return;
        }
    };

    if head.is_connect {
        handle_connect_tunnel(client, head, app, entries).await;
    } else {
        handle_http_request(client, head, leftover, app, entries).await;
    }
}

pub async fn start_proxy_server(
    app: AppHandle,
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
    port: u16,
) -> Result<ProxyStatus, String> {
    start_proxy_server_inner(Some(app), runtime_slot, entries, port).await
}

pub async fn start_proxy_server_headless(
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
    port: u16,
) -> Result<ProxyStatus, String> {
    start_proxy_server_inner(None, runtime_slot, entries, port).await
}

async fn start_proxy_server_inner(
    app: Option<AppHandle>,
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
    port: u16,
) -> Result<ProxyStatus, String> {
    // Stop existing server if running
    stop_proxy_server(runtime_slot.clone()).await?;

    let bind_addr = format!("0.0.0.0:{port}");
    let listener = TcpListener::bind(&bind_addr)
        .await
        .map_err(|e| format!("Failed to bind proxy on {bind_addr}: {e}"))?;

    let lan_ip = detect_lan_ip();
    let started_at = Utc::now().to_rfc3339();
    let (stop_tx, mut stop_rx) = watch::channel(false);

    {
        let mut guard = runtime_slot.lock().await;
        *guard = Some(ProxyRuntime {
            port,
            bind_addr: bind_addr.clone(),
            lan_ip: lan_ip.clone(),
            started_at: started_at.clone(),
            stop_tx,
        });
    }

    let entries_for_task = entries.clone();
    let app_for_task = app.clone();
    tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = stop_rx.changed() => {
                    if *stop_rx.borrow() {
                        break;
                    }
                }
                accept_res = listener.accept() => {
                    match accept_res {
                        Ok((stream, _peer)) => {
                            let app_clone = app_for_task.clone();
                            let entries_clone = entries_for_task.clone();
                            tokio::spawn(async move {
                                handle_client(stream, app_clone, entries_clone).await;
                            });
                        }
                        Err(_) => {
                            tokio::time::sleep(Duration::from_millis(50)).await;
                        }
                    }
                }
            }
        }
    });

    let captured_count = entries.lock().await.len();
    Ok(ProxyStatus {
        running: true,
        port,
        bind_addr,
        lan_ip,
        started_at: Some(started_at),
        captured_count,
    })
}

pub async fn stop_proxy_server(
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
) -> Result<(), String> {
    let mut guard = runtime_slot.lock().await;
    if let Some(rt) = guard.take() {
        let _ = rt.stop_tx.send(true);
    }
    Ok(())
}

pub async fn get_proxy_status(
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
) -> ProxyStatus {
    let guard = runtime_slot.lock().await;
    let captured_count = entries.lock().await.len();
    if let Some(rt) = guard.as_ref() {
        ProxyStatus {
            running: true,
            port: rt.port,
            bind_addr: rt.bind_addr.clone(),
            lan_ip: rt.lan_ip.clone(),
            started_at: Some(rt.started_at.clone()),
            captured_count,
        }
    } else {
        ProxyStatus {
            running: false,
            port: 8888,
            bind_addr: "0.0.0.0:8888".to_string(),
            lan_ip: detect_lan_ip(),
            started_at: None,
            captured_count,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_absolute_http_request() {
        let raw = "GET http://example.com:8080/api/v1/users?active=true HTTP/1.1\r\nHost: example.com:8080\r\nUser-Agent: OkHttp\r\n\r\n";
        let head = parse_request_head(raw).unwrap();
        assert_eq!(head.method, "GET");
        assert_eq!(head.host, "example.com");
        assert_eq!(head.port, 8080);
        assert_eq!(head.path, "/api/v1/users?active=true");
        assert!(!head.is_connect);
        assert_eq!(head.headers.get("user-agent").map(String::as_str), Some("OkHttp"));
    }

    #[test]
    fn parses_https_connect_request() {
        let raw = "CONNECT api.github.com:443 HTTP/1.1\r\nHost: api.github.com:443\r\n\r\n";
        let head = parse_request_head(raw).unwrap();
        assert_eq!(head.method, "CONNECT");
        assert_eq!(head.host, "api.github.com");
        assert_eq!(head.port, 443);
        assert!(head.is_connect);
    }

    #[test]
    fn parses_origin_form_request() {
        let raw = "POST /login HTTP/1.1\r\nHost: localhost:3000\r\nContent-Length: 42\r\n\r\n";
        let head = parse_request_head(raw).unwrap();
        assert_eq!(head.method, "POST");
        assert_eq!(head.host, "localhost");
        assert_eq!(head.port, 3000);
        assert_eq!(head.path, "/login");
        assert_eq!(head.content_length, Some(42));
    }

    #[test]
    fn parses_response_head_status_and_headers() {
        let raw = "HTTP/1.1 201 Created\r\nContent-Type: application/json\r\nContent-Length: 19\r\n\r\n";
        let (status, headers, len) = parse_response_head(raw);
        assert_eq!(status, Some(201));
        assert_eq!(len, Some(19));
        assert_eq!(
            headers.get("content-type").map(String::as_str),
            Some("application/json")
        );
    }

    #[test]
    fn truncates_body_preview_safely() {
        let data = b"hello world";
        let (s, truncated) = truncate_utf8(data, 5);
        assert_eq!(s, "hello");
        assert!(truncated);

        let (full, truncated2) = truncate_utf8(data, 20);
        assert_eq!(full, "hello world");
        assert!(!truncated2);
    }
}
