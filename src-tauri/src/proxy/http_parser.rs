use std::collections::HashMap;

use tokio::io::AsyncReadExt;
use tokio::net::TcpStream;

const MAX_HEADER_BYTES: usize = 64 * 1024;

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

pub(super) fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n").map(|i| i + 4)
}

pub(super) async fn read_head_bytes(stream: &mut TcpStream) -> Result<(Vec<u8>, Vec<u8>), String> {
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

pub(super) fn format_upstream_request(head: &ParsedRequestHead) -> Vec<u8> {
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
