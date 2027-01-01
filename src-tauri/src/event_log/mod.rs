mod logger;
mod storage;
mod types;

#[cfg(test)]
mod tests;

pub use logger::EventLogger;
pub use types::{
    EventLogEntry, EventLogExportResult, EventLogFileInfo, EventLogFilter, EventLogStats,
};

use once_cell::sync::Lazy;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::AppHandle;

/// Retain daily event log files for up to 7 days.
pub const DEFAULT_RETENTION_DAYS: i64 = 7;
/// Safety cap for total event log size on disk (100 MiB).
pub const DEFAULT_MAX_TOTAL_BYTES: u64 = 100 * 1024 * 1024;
/// Cap individual stdout/stderr capture per entry to prevent a single huge dump from filling the log.
pub(super) const MAX_ENTRY_OUTPUT_BYTES: usize = 64 * 1024;
/// Max entries kept in memory for fast live UI rendering.
pub(super) const MAX_MEMORY_ENTRIES: usize = 2000;
/// Run disk retention/size check every N writes.
pub(super) const CLEANUP_EVERY_N_WRITES: u64 = 50;

pub(super) const LOG_FILE_PREFIX: &str = "event-log-";
pub(super) const LOG_FILE_SUFFIX: &str = ".jsonl";

static GLOBAL_LOGGER: Lazy<Arc<EventLogger>> = Lazy::new(|| {
    let dir = resolve_log_dir();
    Arc::new(EventLogger::new(
        dir,
        DEFAULT_RETENTION_DAYS,
        DEFAULT_MAX_TOTAL_BYTES,
    ))
});

fn resolve_log_dir() -> PathBuf {
    let base = dirs::data_local_dir()
        .or_else(dirs::config_dir)
        .unwrap_or_else(std::env::temp_dir);
    base.join("developer-utilities-kit-for-android")
        .join("event-logs")
}

/// Returns the process-wide event logger instance.
pub fn global() -> Arc<EventLogger> {
    GLOBAL_LOGGER.clone()
}

/// Registers the Tauri `AppHandle` so new event logs are emitted live to the UI.
pub fn set_app_handle(handle: AppHandle) {
    GLOBAL_LOGGER.set_app_handle(handle);
}

/// Extracts `-s <serial>` from an adb argument slice if present.
pub fn extract_serial(args: &[&str]) -> Option<String> {
    let mut iter = args.iter();
    while let Some(arg) = iter.next() {
        if *arg == "-s" {
            return iter.next().map(|s| (*s).to_string());
        }
    }
    None
}

/// Formats an executable + args as a readable shell-style command line.
pub fn format_command(bin: &str, args: &[&str]) -> String {
    let display_bin = Path::new(bin)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(bin);

    let mut parts = Vec::with_capacity(args.len() + 1);
    parts.push(display_bin.to_string());
    for arg in args {
        if arg.contains(' ') || arg.contains('\t') || arg.contains('\n') || arg.contains('"') {
            parts.push(format!("\"{}\"", arg.replace('"', "\\\"")));
        } else {
            parts.push((*arg).to_string());
        }
    }
    parts.join(" ")
}

/// Convenience wrapper for recording an event to the global logger.
#[allow(clippy::too_many_arguments)]
pub fn record(
    category: &str,
    action: &str,
    serial: Option<String>,
    command: String,
    args: Vec<String>,
    stdout_raw: &str,
    stderr_raw: &str,
    exit_code: Option<i32>,
    success: bool,
    duration_ms: u64,
    meta: Option<String>,
) -> EventLogEntry {
    global().record(
        category,
        action,
        serial,
        command,
        args,
        stdout_raw,
        stderr_raw,
        exit_code,
        success,
        duration_ms,
        meta,
    )
}
