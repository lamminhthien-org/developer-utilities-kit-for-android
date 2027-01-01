use super::storage::{enforce_limits_in_dir, list_log_files_sorted, log_filename_for_date};
use super::{
    extract_serial, format_command, EventLogEntry, EventLogFilter, EventLogger,
    DEFAULT_MAX_TOTAL_BYTES,
};
use chrono::NaiveDate;
use flate2::read::GzDecoder;
use std::fs::{self, File};
use std::io::Read;
use std::path::PathBuf;
use uuid::Uuid;

fn temp_log_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("duk-event-log-test-{name}-{}", Uuid::new_v4()));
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
        vec![
            "-s".into(),
            "emulator-5554".into(),
            "shell".into(),
            "wm size".into(),
        ],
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
        vec![
            "-s".into(),
            "emulator-5554".into(),
            "shell".into(),
            "badcmd".into(),
        ],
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
