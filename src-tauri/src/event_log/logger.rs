use super::storage::{
    enforce_limits_in_dir, entry_matches_filter, list_log_files_sorted, log_filename_for_date,
    truncate_utf8,
};
use super::types::{
    EventLogEntry, EventLogExportResult, EventLogFileInfo, EventLogFilter, EventLogStats,
};
use super::{CLEANUP_EVERY_N_WRITES, MAX_ENTRY_OUTPUT_BYTES, MAX_MEMORY_ENTRIES};
use chrono::{DateTime, Utc};
use flate2::write::GzEncoder;
use flate2::Compression;
use std::collections::VecDeque;
use std::fs::{self, File, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, RwLock};
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

pub struct EventLogger {
    dir: PathBuf,
    retention_days: i64,
    max_total_bytes: u64,
    memory: Mutex<VecDeque<EventLogEntry>>,
    write_counter: Mutex<u64>,
    file_lock: Mutex<()>,
    app_handle: RwLock<Option<AppHandle>>,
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

    pub(super) fn set_app_handle(&self, handle: AppHandle) {
        if let Ok(mut guard) = self.app_handle.write() {
            *guard = Some(handle);
        }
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
        let oldest_date = raw_files
            .first()
            .map(|(_, d, _)| d.format("%Y-%m-%d").to_string());
        let newest_date = raw_files
            .last()
            .map(|(_, d, _)| d.format("%Y-%m-%d").to_string());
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
