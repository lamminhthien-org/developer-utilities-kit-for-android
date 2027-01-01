use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use std::time::{Duration, Instant};

use chrono::Utc;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::sync::Mutex;
use uuid::Uuid;

use crate::models::ProxyCaptureEntry;

use super::http_parser::{
    format_upstream_request, parse_request_head, parse_response_head, read_head_bytes,
    truncate_utf8, ParsedRequestHead,
};

pub(super) const MAX_CAPTURED_ENTRIES: usize = 1000;
const MAX_BODY_PREVIEW_BYTES: usize = 64 * 1024;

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

pub(super) async fn handle_client(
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
