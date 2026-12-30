use chrono::{DateTime, NaiveDate, Utc};
use flate2::write::GzEncoder;
use flate2::Compression;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::fs::{self, File, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, RwLock};
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

/// Retain daily event log files for up to 7 days.
pub const DEFAULT_RETENTION_DAYS: i64 = 7;
/// Safety cap for total event log size on disk (100 MiB).
pub const DEFAULT_MAX_TOTAL_BYTES: u64 = 100 * 1024 * 1024;
/// Cap individual stdout/stderr capture per entry to prevent a single huge dump from filling the log.
const MAX_ENTRY_OUTPUT_BYTES: usize = 64 * 1024;
/// Max entries kept in memory for fast live UI rendering.
const MAX_MEMORY_ENTRIES: usize = 2000;
/// Run disk retention/size check every N writes.
const CLEANUP_EVERY_N_WRITES: u64 = 50;

const LOG_FILE_PREFIX: &str = "event-log-";
const LOG_FILE_SUFFIX: &str = ".jsonl";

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

pub struct EventLogger {
    dir: PathBuf,
    retention_days: i64,
    max_total_bytes: u64,
    memory: Mutex<VecDeque<EventLogEntry>>,
    write_counter: Mutex<u64>,
    file_lock: Mutex<()>,
    app_handle: RwLock<Option<AppHandle>>,
}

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
    if let Ok(mut guard) = GLOBAL_LOGGER.app_handle.write() {
        *guard = Some(handle);
    }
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

fn truncate_utf8(input: &str, max_bytes: usize) -> (String, bool) {
    if input.len() <= max_bytes {
        return (input.to_string(), false);
    }
    let mut end = max_bytes;
    while end > 0 && !input.is_char_boundary(end) {
        end -= 1;
    }
    (input[..end].to_string(), true)
}

fn log_filename_for_date(date: NaiveDate) -> String {
    format!("{LOG_FILE_PREFIX}{}{LOG_FILE_SUFFIX}", date.format("%Y-%m-%d"))
}

fn parse_log_date(filename: &str) -> Option<NaiveDate> {
    let stripped = filename.strip_prefix(LOG_FILE_PREFIX)?.strip_suffix(LOG_FILE_SUFFIX)?;
    NaiveDate::parse_from_str(stripped, "%Y-%m-%d").ok()
}

fn list_log_files_sorted(dir: &Path) -> Vec<(PathBuf, NaiveDate, u64)> {
    let Ok(rd) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut files = Vec::new();
    for entry in rd.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let Some(date) = parse_log_date(name) else {
            continue;
        };
        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        files.push((path, date, size));
    }
    // Sort oldest -> newest
    files.sort_by_key(|(_, date, _)| *date);
    files
}

fn trim_file_to_max_bytes(path: &Path, max_bytes: u64) {
    let Ok(content) = fs::read(path) else {
        return;
    };
    if content.len() as u64 <= max_bytes {
        return;
    }
    let keep = (max_bytes / 2).max(1024) as usize;
    let start = content.len().saturating_sub(keep);
    // Advance to the next newline so we keep complete JSONL records
    let slice = &content[start..];
    let trimmed = if let Some(pos) = slice.iter().position(|b| *b == b'\n') {
        &slice[pos + 1..]
    } else {
        slice
    };
    let _ = fs::write(path, trimmed);
}

fn enforce_limits_in_dir(dir: &Path, retention_days: i64, max_total_bytes: u64, today: NaiveDate) {
    let cutoff_date = today - chrono::Duration::days(retention_days.saturating_sub(1));
    let mut files = list_log_files_sorted(dir);

    // 1. Delete files older than retention window
    files.retain(|(path, date, _)| {
        if *date < cutoff_date {
            let _ = fs::remove_file(path);
            false
        } else {
            true
        }
    });

    // 2. Enforce total max size (delete oldest files first)
    let mut total: u64 = files.iter().map(|(_, _, sz)| *sz).sum();
    while total > max_total_bytes && files.len() > 1 {
        let (oldest_path, _, oldest_sz) = files.remove(0);
        if fs::remove_file(&oldest_path).is_ok() {
            total = total.saturating_sub(oldest_sz);
        } else {
            break;
        }
    }

    // 3. Safety net: if a single active file alone exceeds max_total_bytes, keep the newest half
    if total > max_total_bytes {
        if let Some((only_path, _, _)) = files.first() {
            trim_file_to_max_bytes(only_path, max_total_bytes);
        }
    }
}

fn entry_matches_filter(entry: &EventLogEntry, filter: &EventLogFilter) -> bool {
    if filter.success_only && !entry.success {
        return false;
    }
    if filter.failed_only && entry.success {
        return false;
    }
    if let Some(ref cat) = filter.category {
        if !cat.is_empty() && cat != "all" && !entry.category.eq_ignore_ascii_case(cat) {
            return false;
        }
    }
    if let Some(ref ser) = filter.serial {
        if !ser.is_empty() && ser != "all" {
            if entry.serial.as_deref() != Some(ser.as_str()) {
                return false;
            }
        }
    }
    if let Some(ref q) = filter.search {
        let q = q.trim().to_lowercase();
        if !q.is_empty() {
            let hay_match = entry.command.to_lowercase().contains(&q)
                || entry.action.to_lowercase().contains(&q)
                || entry.stdout.to_lowercase().contains(&q)
                || entry.stderr.to_lowercase().contains(&q)
                || entry
                    .serial
                    .as_deref()
                    .map(|s| s.to_lowercase().contains(&q))
                    .unwrap_or(false)
                || entry
                    .meta
                    .as_deref()
                    .map(|m| m.to_lowercase().contains(&q))
                    .unwrap_or(false);
            if !hay_match {
                return false;
            }
        }
    }
    true
}

impl EventLogger {
    pub fn new(dir: PathBuf, retention_days: i64, max_total_bytes: u64) -> Self {
        let _ = fs::create_dir_all(&dir);
        enforce_limits_in_dir(&dir, retention_days, max_total_bytes, Utc::now().date_naive());

        let logger = Self {
            dir,
            retention_days,
            max_total_bytes,
            memory: Mutex::new(VecDeque::with_capacity(MAX_MEMORY_ENTRIES)),
            write_counter: Mutex::new(0),
            file_lock: Mutex::new(()),
            app_handle: RwLock::new(None),
        };
        logger.warm_memory_cache();
        logger
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    fn warm_memory_cache(&self) {
        let files = list_log_files_sorted(&self.dir);
        let mut loaded: VecDeque<EventLogEntry> = VecDeque::new();
        // Load from most recent files up to MAX_MEMORY_ENTRIES
        for (path, _, _) in files.iter().rev() {
            if loaded.len() >= MAX_MEMORY_ENTRIES {
                break;
            }
            let Ok(file) = File::open(path) else {
                continue;
            };
            let reader = BufReader::new(file);
            let mut file_entries = Vec::new();
            for line in reader.lines().map_while(Result::ok) {
                if line.trim().is_empty() {
                    continue;
                }
                if let Ok(entry) = serde_json::from_str::<EventLogEntry>(&line) {
                    file_entries.push(entry);
                }
            }
            for entry in file_entries.into_iter().rev() {
                if loaded.len() >= MAX_MEMORY_ENTRIES {
                    break;
                }
                loaded.push_front(entry);
            }
        }
        if let Ok(mut guard) = self.memory.lock() {
            *guard = loaded;
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn record(
        &self,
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
        let now: DateTime<Utc> = Utc::now();
        let (stdout, stdout_truncated) = truncate_utf8(stdout_raw, MAX_ENTRY_OUTPUT_BYTES);
        let (stderr, stderr_truncated) = truncate_utf8(stderr_raw, MAX_ENTRY_OUTPUT_BYTES);

        let entry = EventLogEntry {
            id: Uuid::new_v4().to_string(),
            timestamp: now.to_rfc3339(),
            category: category.to_string(),
            action: action.to_string(),
            serial,
            command,
            args,
            stdout,
            stderr,
            stdout_truncated,
            stderr_truncated,
            exit_code,
            success,
            duration_ms,
            meta,
        };

        // 1. Append to memory ring buffer
        if let Ok(mut mem) = self.memory.lock() {
            if mem.len() >= MAX_MEMORY_ENTRIES {
                mem.pop_front();
            }
            mem.push_back(entry.clone());
        }

        // 2. Append to daily JSONL file & enforce retention/size caps periodically
        let should_cleanup = {
            let mut c = self.write_counter.lock().unwrap_or_else(|e| e.into_inner());
            *c += 1;
            *c % CLEANUP_EVERY_N_WRITES == 0
        };

        if let Ok(_guard) = self.file_lock.lock() {
            let _ = fs::create_dir_all(&self.dir);
            let file_path = self.dir.join(log_filename_for_date(now.date_naive()));
            if let Ok(line) = serde_json::to_string(&entry) {
                if let Ok(mut f) = OpenOptions::new()
                    .create(true)
                    .append(true)
                    .open(&file_path)
                {
                    let _ = writeln!(f, "{line}");
                }
            }
            if should_cleanup {
                enforce_limits_in_dir(
                    &self.dir,
                    self.retention_days,
                    self.max_total_bytes,
                    now.date_naive(),
                );
            }
        }

        // 3. Emit live event to frontend if registered
        if let Ok(handle_guard) = self.app_handle.read() {
            if let Some(ref app) = *handle_guard {
                let _ = app.emit("event-log-entry", &entry);
            }
        }

        entry
    }

    pub fn query(&self, filter: &EventLogFilter) -> Vec<EventLogEntry> {
        let limit = filter.limit.unwrap_or(500).clamp(1, 5000);
        let today = Utc::now().date_naive();
        let cutoff = filter
            .days
            .map(|d| today - chrono::Duration::days((d as i64).saturating_sub(1)));

        // When days == None or 1, try reading from memory first if fast
        let files = list_log_files_sorted(&self.dir);
        let mut results: Vec<EventLogEntry> = Vec::new();

        // Walk newest -> oldest so limit returns the latest entries first
        for (path, date, _) in files.iter().rev() {
            if let Some(cut) = cutoff {
                if *date < cut {
                    break;
                }
            }
            let Ok(file) = File::open(path) else {
                continue;
            };
            let reader = BufReader::new(file);
            let mut file_lines = Vec::new();
            for line in reader.lines().map_while(Result::ok) {
                if !line.trim().is_empty() {
                    file_lines.push(line);
                }
            }
            for line in file_lines.into_iter().rev() {
                let Ok(entry) = serde_json::from_str::<EventLogEntry>(&line) else {
                    continue;
                };
                if entry_matches_filter(&entry, filter) {
                    results.push(entry);
                    if results.len() >= limit {
                        return results;
                    }
                }
            }
        }

        results
    }

    pub fn stats(&self) -> EventLogStats {
        let today = Utc::now().date_naive();
        if let Ok(_guard) = self.file_lock.lock() {
            enforce_limits_in_dir(&self.dir, self.retention_days, self.max_total_bytes, today);
        }
        let raw_files = list_log_files_sorted(&self.dir);
        let total_bytes: u64 = raw_files.iter().map(|(_, _, sz)| *sz).sum();
        let oldest_date = raw_files.first().map(|(_, d, _)| d.format("%Y-%m-%d").to_string());
        let newest_date = raw_files.last().map(|(_, d, _)| d.format("%Y-%m-%d").to_string());
        let memory_entry_count = self.memory.lock().map(|m| m.len()).unwrap_or(0);

        let files = raw_files
            .into_iter()
            .rev()
            .map(|(path, date, size_bytes)| EventLogFileInfo {
                filename: path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or_default()
                    .to_string(),
                date: date.format("%Y-%m-%d").to_string(),
                size_bytes,
            })
            .collect::<Vec<_>>();

        EventLogStats {
            log_dir: self.dir.to_string_lossy().to_string(),
            total_bytes,
            max_bytes: self.max_total_bytes,
            retention_days: self.retention_days as u32,
            file_count: files.len(),
            memory_entry_count,
            oldest_date,
            newest_date,
            files,
        }
    }

    pub fn clear(&self) -> EventLogStats {
        if let Ok(_guard) = self.file_lock.lock() {
            for (path, _, _) in list_log_files_sorted(&self.dir) {
                let _ = fs::remove_file(path);
            }
        }
        if let Ok(mut mem) = self.memory.lock() {
            mem.clear();
        }
        self.stats()
    }

    pub fn export_gzip(
        &self,
        save_path: Option<String>,
        filter: &EventLogFilter,
    ) -> Result<EventLogExportResult, String> {
        let out_path = match save_path.filter(|s| !s.trim().is_empty()) {
            Some(p) => PathBuf::from(p),
            None => {
                let base = dirs::download_dir()
                    .or_else(dirs::home_dir)
                    .unwrap_or_else(std::env::temp_dir);
                let ts = Utc::now().format("%Y%m%d-%H%M%S");
                base.join(format!("adb-event-log-{ts}.jsonl.gz"))
            }
        };

        if let Some(parent) = out_path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("Failed to create export directory: {e}"))?;
            }
        }

        let today = Utc::now().date_naive();
        let cutoff = filter
            .days
            .map(|d| today - chrono::Duration::days((d as i64).saturating_sub(1)));
        let has_entry_filter = filter
            .category
            .as_deref()
            .map(|c| !c.is_empty() && c != "all")
            .unwrap_or(false)
            || filter
                .serial
                .as_deref()
                .map(|s| !s.is_empty() && s != "all")
                .unwrap_or(false)
            || filter
                .search
                .as_deref()
                .map(|q| !q.trim().is_empty())
                .unwrap_or(false)
            || filter.success_only
            || filter.failed_only;

        let files = list_log_files_sorted(&self.dir);
        let out_file = File::create(&out_path)
            .map_err(|e| format!("Failed to create gzip file {}: {e}", out_path.display()))?;
        let mut encoder = GzEncoder::new(out_file, Compression::default());

        let mut entry_count: usize = 0;
        let mut raw_bytes: u64 = 0;

        for (path, date, _) in files {
            if let Some(cut) = cutoff {
                if date < cut {
                    continue;
                }
            }
            let Ok(file) = File::open(&path) else {
                continue;
            };
            let reader = BufReader::new(file);
            for line in reader.lines().map_while(Result::ok) {
                if line.trim().is_empty() {
                    continue;
                }
                if has_entry_filter {
                    let Ok(entry) = serde_json::from_str::<EventLogEntry>(&line) else {
                        continue;
                    };
                    if !entry_matches_filter(&entry, filter) {
                        continue;
                    }
                }
                raw_bytes += (line.len() + 1) as u64;
                entry_count += 1;
                encoder
                    .write_all(line.as_bytes())
                    .and_then(|_| encoder.write_all(b"\n"))
                    .map_err(|e| format!("Failed writing gzip stream: {e}"))?;
            }
        }

        encoder
            .finish()
            .map_err(|e| format!("Failed finalizing gzip archive: {e}"))?;

        let compressed_bytes = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);

        Ok(EventLogExportResult {
            path: out_path.to_string_lossy().to_string(),
            entry_count,
            raw_bytes,
            compressed_bytes,
        })
    }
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

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::read::GzDecoder;
    use std::io::Read;

    fn temp_log_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir()
            .join(format!("duk-event-log-test-{name}-{}", Uuid::new_v4()));
        let _ = fs::create_dir_all(&dir);
        dir
    }

    #[test]
    fn extracts_serial_and_formats_command() {
        let args = ["-s", "emulator-5554", "shell", "wm size"];
        assert_eq!(extract_serial(&args), Some("emulator-5554".to_string()));
        assert_eq!(
            format_command("/opt/sdk/platform-tools/adb", &args),
            "adb -s emulator-5554 shell \"wm size\""
        );
    }

    #[test]
    fn enforces_7_day_retention() {
        let dir = temp_log_dir("retention");
        let today = NaiveDate::from_ymd_opt(2026, 12, 30).unwrap();
        let old_date = today - chrono::Duration::days(8);
        let kept_date = today - chrono::Duration::days(6);

        let old_file = dir.join(log_filename_for_date(old_date));
        let kept_file = dir.join(log_filename_for_date(kept_date));
        let today_file = dir.join(log_filename_for_date(today));

        fs::write(&old_file, "{}\n").unwrap();
        fs::write(&kept_file, "{}\n").unwrap();
        fs::write(&today_file, "{}\n").unwrap();

        enforce_limits_in_dir(&dir, 7, DEFAULT_MAX_TOTAL_BYTES, today);

        assert!(!old_file.exists(), "file older than 7 days should be pruned");
        assert!(kept_file.exists(), "file within 7 days should be retained");
        assert!(today_file.exists(), "today's file should be retained");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn enforces_max_total_bytes_cap() {
        let dir = temp_log_dir("sizecap");
        let today = NaiveDate::from_ymd_opt(2026, 12, 30).unwrap();
        let payload = "x".repeat(600);

        for offset in [3, 2, 1, 0] {
            let d = today - chrono::Duration::days(offset);
            fs::write(dir.join(log_filename_for_date(d)), format!("{payload}\n")).unwrap();
        }

        enforce_limits_in_dir(&dir, 7, 1300, today);
        let remaining = list_log_files_sorted(&dir);
        let total_size: u64 = remaining.iter().map(|(_, _, s)| *s).sum();
        assert!(total_size <= 1300, "total size {total_size} exceeded cap");
        assert!(remaining.len() <= 2);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn records_queries_and_exports_valid_gzip() {
        let dir = temp_log_dir("gzip");
        let logger = EventLogger::new(dir.clone(), 7, DEFAULT_MAX_TOTAL_BYTES);

        logger.record(
            "adb",
            "run_adb",
            Some("emulator-5554".to_string()),
            "adb -s emulator-5554 shell wm size".to_string(),
            vec!["-s".into(), "emulator-5554".into(), "shell".into(), "wm size".into()],
            "Physical size: 1080x2400",
            "",
            Some(0),
            true,
            42,
            None,
        );
        logger.record(
            "adb",
            "run_adb",
            Some("emulator-5554".to_string()),
            "adb -s emulator-5554 shell badcmd".to_string(),
            vec!["-s".into(), "emulator-5554".into(), "shell".into(), "badcmd".into()],
            "",
            "badcmd: inaccessible or not found",
            Some(127),
            false,
            18,
            None,
        );

        let all = logger.query(&EventLogFilter::default());
        assert_eq!(all.len(), 2);
        assert_eq!(all[0].stdout, "");
        assert!(!all[0].success);

        let failed = logger.query(&EventLogFilter {
            failed_only: true,
            ..Default::default()
        });
        assert_eq!(failed.len(), 1);

        let gz_path = dir.join("export.jsonl.gz");
        let res = logger
            .export_gzip(
                Some(gz_path.to_string_lossy().to_string()),
                &EventLogFilter::default(),
            )
            .expect("export gzip should succeed");
        assert_eq!(res.entry_count, 2);
        assert!(res.compressed_bytes > 0);

        let gz_file = File::open(&gz_path).unwrap();
        let mut decoder = GzDecoder::new(gz_file);
        let mut decompressed = String::new();
        decoder.read_to_string(&mut decompressed).unwrap();
        let lines: Vec<&str> = decompressed.lines().collect();
        assert_eq!(lines.len(), 2);
        let parsed: EventLogEntry = serde_json::from_str(lines[0]).unwrap();
        assert_eq!(parsed.stdout, "Physical size: 1080x2400");

        let _ = fs::remove_dir_all(&dir);
    }
}
