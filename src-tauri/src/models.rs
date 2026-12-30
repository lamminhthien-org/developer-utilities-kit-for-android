use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{watch, Mutex};

// ============================================================
// Environment Check Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolStatus {
    pub name: String,
    pub installed: bool,
    pub version: Option<String>,
    pub path: Option<String>,
    pub install_hints: Vec<InstallHint>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallHint {
    pub label: String,
    pub command: String,
    pub manager: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvStatus {
    pub os: String,
    pub arch: String,
    pub adb: ToolStatus,
    pub scrcpy: ToolStatus,
    pub app_bin_dir: String,
    pub ready: bool,
}

// ============================================================
// Device Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceInfo {
    pub serial: String,
    pub state: String, // "device" | "unauthorized" | "offline" | ...
    pub transport: String, // "usb" | "wifi" | "emulator"
    pub model: Option<String>,
    pub manufacturer: Option<String>,
    pub android_version: Option<String>,
    pub sdk_int: Option<i32>,
    pub battery_level: Option<i32>,
    pub battery_charging: Option<bool>,
    pub resolution: Option<String>,
    pub density: Option<i32>,
    pub ip_address: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayInfo {
    pub physical_size: Option<String>,
    pub override_size: Option<String>,
    pub physical_density: Option<i32>,
    pub override_density: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CutoutOverlay {
    pub package_name: String,
    pub enabled: bool,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenSimState {
    pub physical_size: Option<String>,
    pub override_size: Option<String>,
    pub physical_density: Option<i32>,
    pub override_density: Option<i32>,
    pub active_cutout_overlay: Option<String>,
    pub available_cutouts: Vec<CutoutOverlay>,
    pub density_bucket: Option<String>,
    pub viewport_dp: Option<String>,
    pub smallest_width_dp: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenSimApplyResult {
    pub success: bool,
    pub resolution_applied: bool,
    pub density_applied: bool,
    pub cutout_applied: bool,
    pub cutout_warning: Option<String>,
    pub messages: Vec<String>,
    pub state: ScreenSimState,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenPreview {
    pub data_url: String,
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandResult {
    pub success: bool,
    pub message: String,
    pub stdout: String,
    pub stderr: String,
}

// ============================================================
// Wireless QR & mDNS Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WifiQrPayload {
    pub service_name: String,
    pub password: String,
    pub qr_string: String,
    pub qr_svg: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MdnsService {
    pub name: String,
    pub service_type: String,
    pub address: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WifiPairingEvent {
    pub stage: String, // "waiting" | "pairing" | "connecting" | "connected" | "error"
    pub message: String,
    pub address: Option<String>,
}

// ============================================================
// Connection Troubleshooter Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TroubleshootCheck {
    pub id: String,
    pub title: String,
    pub status: String, // "ok" | "warn" | "error" | "info"
    pub detail: String,
    pub hint: Option<String>,
    pub action: Option<String>, // "restart_adb" | "enable_tcpip" | "open_qr" | "copy_log"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TroubleshootReport {
    pub mode: String, // "wireless" | "cable"
    pub target: Option<String>,
    pub adb_version: Option<String>,
    pub log_path: Option<String>,
    pub recent_errors: Vec<String>,
    pub mdns_services: Vec<MdnsService>,
    pub tcp_reachable: Option<bool>,
    pub checks: Vec<TroubleshootCheck>,
    pub log_tail: Vec<String>,
}

// ============================================================
// Scrcpy Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrcpyConfig {
    pub serial: String,
    pub max_size: Option<u32>,
    pub max_fps: Option<u32>,
    pub video_bit_rate: Option<String>, // e.g. "8M"
    pub no_audio: bool,
    pub always_on_top: bool,
    pub turn_screen_off: bool,
    pub stay_awake: bool,
    pub show_touches: bool,
    pub borderless: bool,
    pub record_path: Option<String>,
    pub window_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrcpySession {
    pub serial: String,
    pub pid: u32,
    pub args: Vec<String>,
    pub started_at: String,
}

// ============================================================
// App Manager Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPackage {
    pub package_name: String,
    pub is_system: bool,
    pub apk_path: Option<String>,
}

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
// Emulator / AVD Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AvdInfo {
    pub name: String,
    pub display_name: Option<String>,
    pub target: Option<String>,
    pub device_name: Option<String>,
    pub ram_mb: Option<i32>,
    pub disk_size_bytes: Option<u64>,
    pub path: String,
}

// ============================================================
// React Native / Metro Debug Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RnLogEntry {
    pub id: String,
    pub timestamp: String,
    pub level: String, // "V" | "D" | "I" | "W" | "E" | "F"
    pub tag: String,
    pub pid: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RnNetworkEntry {
    pub id: String,
    pub timestamp: String,
    pub method: String,
    pub url: String,
    pub status: Option<u16>,
    pub duration_ms: Option<u64>,
    pub source: String, // "OkHttp" | "ReactNativeJS" | "logcat"
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetroStatus {
    pub port: u16,
    pub running: bool,
    pub message: String,
}

// ============================================================
// Device Monitor & Logcat Models
// ============================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessMetric {
    pub pid: u32,
    pub user: String,
    pub cpu_percent: f64,
    pub mem_percent: f64,
    pub res_mb: f64,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppResourceMetric {
    pub package_name: String,
    pub pids: Vec<u32>,
    pub running: bool,
    pub cpu_percent: f64,
    pub pss_mb: f64,
    pub rss_mb: f64,
    pub java_heap_mb: Option<f64>,
    pub native_heap_mb: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceMetrics {
    pub serial: String,
    pub timestamp_ms: u64,
    pub cpu_percent: f64,
    pub cpu_cores: u32,
    pub load_avg: Option<String>,
    pub ram_total_mb: f64,
    pub ram_used_mb: f64,
    pub ram_available_mb: f64,
    pub ram_percent: f64,
    pub swap_total_mb: f64,
    pub swap_used_mb: f64,
    pub top_processes: Vec<ProcessMetric>,
    pub app_metric: Option<AppResourceMetric>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogcatEntry {
    pub id: String,
    pub timestamp: String,
    pub level: String,
    pub tag: String,
    pub pid: Option<String>,
    pub message: String,
    pub is_crash: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogcatConfig {
    pub serial: String,
    pub package_name: Option<String>,
    pub buffer: String, // "all" | "main" | "crash" | "system" | "events"
    pub search: Option<String>,
    pub crashes_only: bool,
}

#[derive(Debug, Clone, Copy)]
pub struct CpuSample {
    pub total: u64,
    pub idle: u64,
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

// ============================================================
// Shared App State
// ============================================================

pub struct ActiveRecorder {
    pub serial: String,
    pub stop_tx: watch::Sender<bool>,
    pub screen_width: i32,
    pub screen_height: i32,
    pub raw_output: Arc<Mutex<Vec<String>>>,
}

pub struct AppState {
    pub adb_path: Arc<Mutex<Option<String>>>,
    pub scrcpy_path: Arc<Mutex<Option<String>>>,
    pub scrcpy_pids: Arc<Mutex<HashMap<String, ScrcpySession>>>,
    pub macro_recorder: Arc<Mutex<Option<ActiveRecorder>>>,
    pub macro_stop_tx: Arc<Mutex<Option<watch::Sender<bool>>>>,
    pub qr_stop_tx: Arc<Mutex<Option<watch::Sender<bool>>>>,
    pub rn_log_stop_tx: Arc<Mutex<Option<watch::Sender<bool>>>>,
    pub logcat_stop_tx: Arc<Mutex<Option<watch::Sender<bool>>>>,
    pub prev_cpu_samples: Arc<Mutex<HashMap<String, CpuSample>>>,
    pub proxy_runtime: Arc<Mutex<Option<crate::proxy::ProxyRuntime>>>,
    pub proxy_entries: Arc<Mutex<std::collections::VecDeque<ProxyCaptureEntry>>>,
    pub mitm_stop_tx: Arc<Mutex<Option<watch::Sender<bool>>>>,
    pub mitm_port: Arc<Mutex<Option<u16>>>,
    pub net_drop_stop_tx: Arc<Mutex<Option<watch::Sender<bool>>>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            adb_path: Arc::new(Mutex::new(None)),
            scrcpy_path: Arc::new(Mutex::new(None)),
            scrcpy_pids: Arc::new(Mutex::new(HashMap::new())),
            macro_recorder: Arc::new(Mutex::new(None)),
            macro_stop_tx: Arc::new(Mutex::new(None)),
            qr_stop_tx: Arc::new(Mutex::new(None)),
            rn_log_stop_tx: Arc::new(Mutex::new(None)),
            logcat_stop_tx: Arc::new(Mutex::new(None)),
            prev_cpu_samples: Arc::new(Mutex::new(HashMap::new())),
            proxy_runtime: Arc::new(Mutex::new(None)),
            proxy_entries: Arc::new(Mutex::new(std::collections::VecDeque::new())),
            mitm_stop_tx: Arc::new(Mutex::new(None)),
            mitm_port: Arc::new(Mutex::new(None)),
            net_drop_stop_tx: Arc::new(Mutex::new(None)),
        }
    }
}
