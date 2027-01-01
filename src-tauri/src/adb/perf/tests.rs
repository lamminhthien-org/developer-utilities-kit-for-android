use super::*;

#[test]
fn parses_exit_info_multiple_entries() {
    let sample = r#"
ACTIVITY MANAGER PROCESS EXIT INFO (dumpsys activity exit-info)
  Historical Process Exit for uid=10234
        ApplicationExitInfo #0:
          timestamp=2025-03-15 14:22:08.123 pid=12345 realUid=10234 packageUid=10234 definingUid=10234 user=0
          process=com.example.app reason=10 (USER REQUESTED) subreason=21 (FORCE STOP) status=0
          importance=100 pss=45MB rss=112MB description=stop com.example.app due to from pid 999 state=empty trace=null
        ApplicationExitInfo #1:
          timestamp=2025-03-15 14:10:01.004 pid=9876 realUid=10234 packageUid=10234 definingUid=10234 user=0
          process=com.example.app:worker reason=4 (APP CRASH(EXCEPTION)) subreason=0 (UNKNOWN) status=0
          importance=300 pss=22MB rss=80MB description=crash state=empty trace=/data/system/procexitstore/trace.pb
"#;

    let items = parse_exit_info(sample);
    assert_eq!(items.len(), 2);

    let first = &items[0];
    assert_eq!(first.pid, Some(12345));
    assert_eq!(first.process, "com.example.app");
    assert_eq!(first.timestamp, "2025-03-15 14:22:08.123");
    assert_eq!(first.reason, "USER REQUESTED");
    assert_eq!(first.subreason.as_deref(), Some("FORCE STOP"));
    assert_eq!(first.status, Some(0));
    assert_eq!(first.importance.as_deref(), Some("100"));
    assert_eq!(first.pss.as_deref(), Some("45MB"));
    assert_eq!(first.rss.as_deref(), Some("112MB"));
    assert_eq!(
        first.description.as_deref(),
        Some("stop com.example.app due to from pid 999")
    );
    assert!(first.raw.contains("ApplicationExitInfo #0:"));

    let second = &items[1];
    assert_eq!(second.pid, Some(9876));
    assert_eq!(second.process, "com.example.app:worker");
    assert_eq!(second.reason, "APP CRASH(EXCEPTION)");
    assert_eq!(second.subreason.as_deref(), Some("UNKNOWN"));
    assert_eq!(second.importance.as_deref(), Some("300"));
    assert_eq!(second.description.as_deref(), Some("crash"));
}

#[test]
fn parses_exit_info_anr_and_low_memory() {
    let sample = r#"
        ApplicationExitInfo #0:
          timestamp=2025-04-01 09:00:00.000 pid=4200 realUid=10100 packageUid=10100 definingUid=10100 user=0
          process=com.foo.bar reason=6 (ANR) subreason=0 (UNKNOWN) status=0
          importance=100 pss=120MB rss=210MB description=Input dispatching timed out state=empty trace=null
        ApplicationExitInfo #1:
          timestamp=2025-04-01 08:55:12.456 pid=3100 realUid=10100 packageUid=10100 definingUid=10100 user=0
          process=com.foo.bar reason=3 (LOW_MEMORY) subreason=0 (UNKNOWN) status=0
          importance=400 pss=60MB rss=95MB description=null state=empty trace=null
"#;

    let items = parse_exit_info(sample);
    assert_eq!(items.len(), 2);
    assert_eq!(items[0].reason, "ANR");
    assert_eq!(
        items[0].description.as_deref(),
        Some("Input dispatching timed out")
    );
    assert_eq!(items[1].reason, "LOW_MEMORY");
    assert_eq!(items[1].description, None);
}

#[test]
fn parses_gfx_info_summary_and_histogram() {
    let sample = r#"
Applications Graphics Acceleration Info:
Uptime: 12345678 Realtime: 23456789

** Graphics info for pid 12345 [com.example.app] **

Stats since: 12000000ns
Total frames rendered: 1420
Janky frames: 42 (2.96%)
Janky frames (legacy): 38 (2.68%)
50th percentile: 6ms
90th percentile: 12ms
95th percentile: 18ms
99th percentile: 32ms
Number Missed Vsync: 5
Number High input latency: 2
HISTOGRAM: 5ms=812 6ms=240 7ms=110 8ms=0 16ms=35 32ms=12 100ms=0
"#;

    let summary = parse_gfx_info("com.example.app", sample);
    assert_eq!(summary.package_name, "com.example.app");
    assert_eq!(summary.total_frames, 1420);
    assert_eq!(summary.janky_frames, 42);
    assert!((summary.janky_percent - 2.96).abs() < 0.001);
    assert_eq!(summary.p50_ms, Some(6.0));
    assert_eq!(summary.p90_ms, Some(12.0));
    assert_eq!(summary.p95_ms, Some(18.0));
    assert_eq!(summary.p99_ms, Some(32.0));
    assert_eq!(
        summary.histogram,
        vec![
            GfxFrameBucket {
                range_ms: "5ms".to_string(),
                count: 812
            },
            GfxFrameBucket {
                range_ms: "6ms".to_string(),
                count: 240
            },
            GfxFrameBucket {
                range_ms: "7ms".to_string(),
                count: 110
            },
            GfxFrameBucket {
                range_ms: "16ms".to_string(),
                count: 35
            },
            GfxFrameBucket {
                range_ms: "32ms".to_string(),
                count: 12
            },
        ]
    );
    assert!(summary.raw_summary.contains("Total frames rendered: 1420"));
    assert!(summary.raw_summary.contains("Number Missed Vsync: 5"));
}

#[test]
fn parses_gfx_info_computes_janky_percent_when_missing() {
    let sample = r#"
Total frames rendered: 200
Janky frames: 25
50th percentile: 7.5ms
"#;
    let summary = parse_gfx_info("com.test.app", sample);
    assert_eq!(summary.total_frames, 200);
    assert_eq!(summary.janky_frames, 25);
    assert!((summary.janky_percent - 12.5).abs() < 0.001);
    assert_eq!(summary.p50_ms, Some(7.5));
    assert_eq!(summary.p90_ms, None);
}

#[test]
fn validates_package_name() {
    assert!(validate_package_name("com.example.app").is_ok());
    assert!(validate_package_name("com.example.app:worker").is_ok());
    assert!(validate_package_name("").is_err());
    assert!(validate_package_name("com.example.app; rm -rf /").is_err());
}
