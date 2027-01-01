use serde::{Deserialize, Serialize};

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
