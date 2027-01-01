use super::device::ScrcpySession;
use super::network_macro::ProxyCaptureEntry;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{watch, Mutex};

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
