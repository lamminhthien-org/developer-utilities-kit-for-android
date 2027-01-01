use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// ============================================================
// Network & GPS Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkState {
    pub wifi_enabled: Option<bool>,
    pub data_enabled: Option<bool>,
    pub airplane_mode: Option<bool>,
    pub http_proxy: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GpsLocation {
    pub lat: f64,
    pub lng: f64,
    pub altitude: Option<f64>,
    pub method: String, // "auto" | "emu" | "broadcast"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkThrottleStatus {
    pub is_emulator: bool,
    pub supported: bool,
    pub download_bps: Option<u64>,
    pub upload_bps: Option<u64>,
    pub min_latency_ms: Option<u64>,
    pub max_latency_ms: Option<u64>,
    pub speed_preset: Option<String>,
    pub delay_preset: Option<String>,
    pub raw_output: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkDropConfig {
    pub serial: String,
    pub mode: String, // "airplane" | "wifi" | "data"
    pub drop_duration_ms: u64,
    pub cycles: u32,
    pub reconnect_gap_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkDropEvent {
    pub stage: String, // "dropping" | "reconnecting" | "waiting" | "completed" | "cancelled" | "error"
    pub mode: String,
    pub current_cycle: u32,
    pub total_cycles: u32,
    pub remaining_ms: u64,
    pub message: String,
}

// ============================================================
// Macro Engine Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum MacroAction {
    Tap {
        x: i32,
        y: i32,
        delay_ms: u64,
    },
    Swipe {
        x1: i32,
        y1: i32,
        x2: i32,
        y2: i32,
        duration_ms: u64,
        delay_ms: u64,
    },
    Sleep {
        duration_ms: u64,
    },
    Text {
        value: String,
        delay_ms: u64,
    },
    Keyevent {
        keycode: i32,
        label: Option<String>,
        delay_ms: u64,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MacroScript {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub screen_width: Option<i32>,
    pub screen_height: Option<i32>,
    pub created_at: String,
    pub actions: Vec<MacroAction>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MacroPlaybackConfig {
    pub serial: String,
    pub script: MacroScript,
    pub loops: u32,
    pub speed: f64, // 0.5 - 2.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MacroPlaybackEvent {
    pub status: String, // "playing" | "step" | "completed" | "stopped" | "error"
    pub current_loop: u32,
    pub total_loops: u32,
    pub current_step: usize,
    pub total_steps: usize,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TouchAxisBounds {
    pub device_path: String,
    pub max_x: i32,
    pub max_y: i32,
}

// ============================================================
// Built-in Network Capture Proxy Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyStatus {
    pub running: bool,
    pub port: u16,
    pub bind_addr: String,
    pub lan_ip: String,
    pub started_at: Option<String>,
    pub captured_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalProxyTools {
    pub mitmproxy_installed: bool,
    pub mitmdump_path: Option<String>,
    pub mitmproxy_cert_path: Option<String>,
    pub proxyman_installed: bool,
    pub charles_installed: bool,
    pub mitmproxy_running: bool,
    pub mitmproxy_port: Option<u16>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyCaptureEntry {
    pub id: String,
    pub timestamp: String,
    pub protocol: String, // "http" | "https"
    pub method: String,
    pub host: String,
    pub port: u16,
    pub path: String,
    pub url: String,
    pub status: Option<u16>,
    pub duration_ms: Option<u64>,
    pub bytes_sent: u64,
    pub bytes_received: u64,
    pub content_type: Option<String>,
    pub encrypted: bool,
    pub error: Option<String>,
    pub request_headers: HashMap<String, String>,
    pub response_headers: HashMap<String, String>,
    pub request_body_preview: Option<String>,
    pub response_body_preview: Option<String>,
    pub body_truncated: bool,
}
