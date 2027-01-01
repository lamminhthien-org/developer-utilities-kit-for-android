use std::collections::HashMap;

use chrono::Utc;
use serde::Deserialize;
use uuid::Uuid;

use crate::models::ProxyCaptureEntry;

pub(super) const MITM_ADDON_SCRIPT: &str = r#"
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
