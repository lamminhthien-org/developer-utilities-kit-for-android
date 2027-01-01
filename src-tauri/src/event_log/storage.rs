use super::types::{EventLogEntry, EventLogFilter};
use super::{LOG_FILE_PREFIX, LOG_FILE_SUFFIX};
use chrono::NaiveDate;
use std::fs;
use std::path::{Path, PathBuf};

pub(super) fn truncate_utf8(input: &str, max_bytes: usize) -> (String, bool) {
    if input.len() <= max_bytes {
        return (input.to_string(), false);
    }
    let mut end = max_bytes;
    while end > 0 && !input.is_char_boundary(end) {
        end -= 1;
    }
    (input[..end].to_string(), true)
}

pub(super) fn log_filename_for_date(date: NaiveDate) -> String {
    format!("{LOG_FILE_PREFIX}{}{LOG_FILE_SUFFIX}", date.format("%Y-%m-%d"))
}

fn parse_log_date(filename: &str) -> Option<NaiveDate> {
    let stripped = filename
        .strip_prefix(LOG_FILE_PREFIX)?
        .strip_suffix(LOG_FILE_SUFFIX)?;
    NaiveDate::parse_from_str(stripped, "%Y-%m-%d").ok()
}

pub(super) fn list_log_files_sorted(dir: &Path) -> Vec<(PathBuf, NaiveDate, u64)> {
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

pub(super) fn enforce_limits_in_dir(
    dir: &Path,
    retention_days: i64,
    max_total_bytes: u64,
    today: NaiveDate,
) {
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

pub(super) fn entry_matches_filter(entry: &EventLogEntry, filter: &EventLogFilter) -> bool {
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
