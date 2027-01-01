use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventLogEntry {
    pub id: String,
    pub timestamp: String,
    pub category: String,
    pub action: String,
    pub serial: Option<String>,
    pub command: String,
    pub args: Vec<String>,
    pub stdout: String,
    pub stderr: String,
    pub stdout_truncated: bool,
    pub stderr_truncated: bool,
    pub exit_code: Option<i32>,
    pub success: bool,
    pub duration_ms: u64,
    pub meta: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventLogFileInfo {
    pub filename: String,
    pub date: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventLogStats {
    pub log_dir: String,
    pub total_bytes: u64,
    pub max_bytes: u64,
    pub retention_days: u32,
    pub file_count: usize,
    pub memory_entry_count: usize,
    pub oldest_date: Option<String>,
    pub newest_date: Option<String>,
    pub files: Vec<EventLogFileInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventLogExportResult {
    pub path: String,
    pub entry_count: usize,
    pub raw_bytes: u64,
    pub compressed_bytes: u64,
}

#[derive(Debug, Clone, Default)]
pub struct EventLogFilter {
    pub limit: Option<usize>,
    pub category: Option<String>,
    pub search: Option<String>,
    pub success_only: bool,
    pub failed_only: bool,
    pub serial: Option<String>,
    pub days: Option<u32>,
}
