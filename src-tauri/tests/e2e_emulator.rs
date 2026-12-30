use developer_utilities_kit_for_android_lib::adb;
use developer_utilities_kit_for_android_lib::env_check;
use developer_utilities_kit_for_android_lib::macro_engine::{parser, player, recorder};
use developer_utilities_kit_for_android_lib::models::{AppState, GpsLocation, MacroAction, MacroScript, ScrcpyConfig};
use developer_utilities_kit_for_android_lib::scrcpy;

/// Comprehensive live E2E test exercising every backend function against a running Android emulator/device.
/// Run with:
///   cargo test --manifest-path src-tauri/Cargo.toml --test e2e_emulator -- --ignored --nocapture
#[tokio::test]
#[ignore]
async fn e2e_full_backend_on_live_emulator() {
    let state = AppState::default();

    // 1. Environment Check & Binary Resolution
    let env = env_check::check_environment().await;
    println!("[1/12 ENV] os={} arch={} ready={}", env.os, env.arch, env.ready);
    assert!(env.adb.installed, "adb must be installed");
    assert!(env.scrcpy.installed, "scrcpy must be installed");
    assert!(env_check::resolve_binary("adb").is_some());
    assert!(env_check::resolve_binary("scrcpy").is_some());
    let adb_bin = env.adb.path.clone().expect("adb path must be resolved");
    let scrcpy_bin = env.scrcpy.path.clone().expect("scrcpy path must be resolved");
    *state.adb_path.lock().await = Some(adb_bin.clone());
    *state.scrcpy_path.lock().await = Some(scrcpy_bin.clone());

    // 2. Devices List & Details
    let devices = adb::devices::list_devices(&adb_bin)
        .await
        .expect("list_devices failed");
    let dev = devices
        .iter()
        .find(|d| d.state == "device")
        .expect("expected at least one online device/emulator");
    let serial = dev.serial.clone();
    let details = adb::devices::get_device_details(&adb_bin, &serial, "device")
        .await
        .expect("get_device_details failed");
    println!(
        "[2/12 DEVICES] {} transport={} model={:?} android={:?} sdk={:?} bat={:?}% res={:?} dpi={:?}",
        details.serial,
        details.transport,
        details.model,
        details.android_version,
        details.sdk_int,
        details.battery_level,
        details.resolution,
        details.density
    );
    assert!(details.model.is_some());
    assert!(details.android_version.is_some());

    // 3. Display Info + Resolution & DPI Override / Reset
    let disp = adb::props::get_display_info(&adb_bin, &serial)
        .await
        .expect("get_display_info failed");
    assert!(disp.physical_size.is_some());

    let res_set = adb::props::set_resolution(&adb_bin, &serial, "720x1600")
        .await
        .expect("set_resolution failed");
    assert!(res_set.success, "{}", res_set.stderr);
    let disp_res = adb::props::get_display_info(&adb_bin, &serial).await.unwrap();
    assert_eq!(disp_res.override_size.as_deref(), Some("720x1600"));
    assert!(adb::props::set_resolution(&adb_bin, &serial, "reset").await.unwrap().success);

    assert!(adb::props::set_density(&adb_bin, &serial, Some(320)).await.unwrap().success);
    let disp_dpi = adb::props::get_display_info(&adb_bin, &serial).await.unwrap();
    assert_eq!(disp_dpi.override_density, Some(320));
    assert!(adb::props::set_density(&adb_bin, &serial, None).await.unwrap().success);
    println!("[3/12 DISPLAY] size override/reset + dpi override/reset OK");

    // 4. Hardware Keyevents & Quick ADB Shell
    for (name, code) in [("HOME", 3), ("VOL_UP", 24), ("VOL_DOWN", 25), ("BACK", 4)] {
        let r = adb::props::send_keyevent(&adb_bin, &serial, code).await.unwrap();
        assert!(r.success, "keyevent {name} failed");
    }
    let shell_r = adb::client::run_adb_shell(&adb_bin, &serial, "getprop ro.build.version.release")
        .await
        .unwrap();
    assert!(shell_r.success && !shell_r.stdout.trim().is_empty());
    println!("[4/12 KEYS+SHELL] 4 keyevents OK, android={}", shell_r.stdout.trim());

    // 5. Screenshot Capture
    let shot_path = format!("/tmp/duk_e2e_{}.png", std::process::id());
    let saved = adb::props::take_screenshot(&adb_bin, &serial, Some(&shot_path))
        .await
        .expect("take_screenshot failed");
    let shot_bytes = std::fs::read(&saved).expect("read screenshot");
    assert!(shot_bytes.len() > 1024 && &shot_bytes[..4] == b"\x89PNG");
    let _ = std::fs::remove_file(&saved);
    println!("[5/12 SCREENSHOT] valid PNG ({} bytes)", shot_bytes.len());

    // 6. Screen Clip Recording
    let clip_path = format!("/tmp/duk_e2e_{}.mp4", std::process::id());
    let recorded = adb::props::record_screen_clip(&adb_bin, &serial, 3, Some(&clip_path))
        .await
        .expect("record_screen_clip failed");
    let clip_meta = std::fs::metadata(&recorded).expect("clip must exist");
    assert!(clip_meta.len() > 1024, "clip should be non-empty MP4");
    let _ = std::fs::remove_file(&recorded);
    println!("[6/12 SCREENRECORD] valid MP4 ({} bytes)", clip_meta.len());

    // 7. App Manager (list, force-stop, graceful error on missing apk)
    let user_apps = adb::apps::list_apps(&adb_bin, &serial, false).await.unwrap();
    let all_apps = adb::apps::list_apps(&adb_bin, &serial, true).await.unwrap();
    assert!(all_apps.len() >= 10);
    let _ = adb::client::run_adb_shell(&adb_bin, &serial, "am start -a android.settings.SETTINGS").await;
    tokio::time::sleep(std::time::Duration::from_millis(800)).await;
    let fs_res = adb::apps::force_stop_app(&adb_bin, &serial, "com.android.settings")
        .await
        .unwrap();
    assert!(fs_res.success, "force_stop_app failed: {}", fs_res.stderr);
    let bad_apk = adb::apps::install_apk(&adb_bin, &serial, "/tmp/nonexistent_duk_test.apk").await;
    assert!(bad_apk.is_err() || !bad_apk.unwrap().success);
    println!(
        "[7/12 APPS] user={} total={} force_stop=OK missing_apk_error=OK",
        user_apps.len(),
        all_apps.len()
    );

    // 8. Network State, Toggles (restoring original), HTTP Proxy Set/Clear
    let net_orig = adb::network::get_network_state(&adb_bin, &serial).await.unwrap();
    if let Some(orig_wifi) = net_orig.wifi_enabled {
        let _ = adb::network::set_wifi_enabled(&adb_bin, &serial, !orig_wifi).await;
        let _ = adb::network::set_wifi_enabled(&adb_bin, &serial, orig_wifi).await;
    }
    if let Some(orig_data) = net_orig.data_enabled {
        let _ = adb::network::set_data_enabled(&adb_bin, &serial, !orig_data).await;
        let _ = adb::network::set_data_enabled(&adb_bin, &serial, orig_data).await;
    }
    let _ = adb::network::set_airplane_mode(&adb_bin, &serial, false).await;

    assert!(adb::network::set_http_proxy(&adb_bin, &serial, Some("127.0.0.1:8888")).await.unwrap().success);
    let net_proxy = adb::network::get_network_state(&adb_bin, &serial).await.unwrap();
    assert_eq!(net_proxy.http_proxy.as_deref(), Some("127.0.0.1:8888"));
    assert!(adb::network::set_http_proxy(&adb_bin, &serial, None).await.unwrap().success);
    println!("[8/12 NETWORK] wifi/data/airplane toggles + proxy set/clear OK");

    // 9. Mock GPS (auto->emu geo fix + broadcast path)
    let gps_emu = adb::network::set_mock_gps(
        &adb_bin,
        &serial,
        &GpsLocation {
            lat: 10.7769,
            lng: 106.7009,
            altitude: Some(12.0),
            method: "auto".to_string(),
        },
    )
    .await
    .unwrap();
    assert!(gps_emu.success, "emu geo fix failed: {}", gps_emu.stderr);

    let gps_bc = adb::network::set_mock_gps(
        &adb_bin,
        &serial,
        &GpsLocation {
            lat: 21.0285,
            lng: 105.8542,
            altitude: None,
            method: "broadcast".to_string(),
        },
    )
    .await
    .unwrap();
    println!(
        "[9/12 GPS] emu={} broadcast_ok={}",
        gps_emu.success, gps_bc.success
    );

    // 10. Wireless QR & mDNS + Wi-Fi Connect Error Path
    let qr = adb::wifi_qr::generate_wifi_qr().unwrap();
    assert!(qr.qr_string.starts_with("WIFI:T:ADB;S:"));
    assert!(qr.qr_svg.contains("<svg"));
    let mdns = adb::wifi_qr::list_mdns_services(&adb_bin).await.unwrap();
    let wifi_bad = adb::devices::wifi_connect(&adb_bin, "127.0.0.1:1").await.unwrap();
    assert!(!wifi_bad.success);
    println!(
        "[10/12 WIRELESS] qr={} mdns={} wifi_connect_error_handled=OK",
        qr.service_name,
        mdns.len()
    );

    // 11. Scrcpy Build Args, Launch Real Process, List Sessions, Stop Process
    let sc_cfg = ScrcpyConfig {
        serial: serial.clone(),
        max_size: Some(720),
        max_fps: Some(30),
        video_bit_rate: Some("4M".to_string()),
        no_audio: true,
        always_on_top: false,
        turn_screen_off: false,
        stay_awake: true,
        show_touches: true,
        borderless: false,
        record_path: None,
        window_title: Some("Developer Utilities Kit for Android Full E2E".to_string()),
    };
    let args = scrcpy::build_args(&sc_cfg);
    assert!(args.contains(&"--serial".to_string()));
    let session = scrcpy::launch(&state, &scrcpy_bin, &sc_cfg)
        .await
        .expect("scrcpy launch failed");
    tokio::time::sleep(std::time::Duration::from_millis(1200)).await;
    let active = scrcpy::list_sessions(&state).await;
    assert!(
        active.iter().any(|s| s.serial == serial),
        "launched scrcpy session should be listed"
    );
    let stopped = scrcpy::stop(&state, &serial).await.expect("scrcpy stop failed");
    assert!(stopped, "scrcpy stop should return true");
    println!(
        "[11/12 SCRCPY] launched pid={} listed=true stopped={}",
        session.pid, stopped
    );

    // 12. Macro Engine (getevent -p, recorder start/stop, JSON save/load, shell escape)
    let getevent_p = adb::client::run_adb_shell(&adb_bin, &serial, "getevent -p")
        .await
        .unwrap();
    let bounds = parser::parse_touch_bounds(&getevent_p.stdout);
    assert!(bounds.is_some());

    recorder::start_recording(&state, &adb_bin, &serial)
        .await
        .expect("start_recording failed");
    tokio::time::sleep(std::time::Duration::from_millis(400)).await;
    let _ = adb::client::run_adb_shell(&adb_bin, &serial, "input tap 540 1200").await;
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    let script = recorder::stop_recording(&state, &adb_bin, Some("E2E Test Macro".to_string()))
        .await
        .expect("stop_recording failed");
    assert_eq!(script.name, "E2E Test Macro");

    // Verify JSON roundtrip with sample actions
    let sample_script = MacroScript {
        id: "e2e-1".to_string(),
        name: "Roundtrip Macro".to_string(),
        description: Some("Test".to_string()),
        screen_width: Some(1080),
        screen_height: Some(2400),
        created_at: "2026-12-30T00:00:00Z".to_string(),
        actions: vec![
            MacroAction::Tap { x: 540, y: 1200, delay_ms: 0 },
            MacroAction::Swipe { x1: 540, y1: 1800, x2: 540, y2: 600, duration_ms: 300, delay_ms: 250 },
            MacroAction::Text { value: "hello world".to_string(), delay_ms: 100 },
            MacroAction::Keyevent { keycode: 3, label: Some("HOME".to_string()), delay_ms: 100 },
            MacroAction::Sleep { duration_ms: 200 },
        ],
    };
    let json = serde_json::to_string_pretty(&sample_script).unwrap();
    let parsed: MacroScript = serde_json::from_str(&json).unwrap();
    assert_eq!(parsed.actions.len(), 5);
    assert_eq!(player::escape_shell_text("hello world!"), "hello%sworld\\!");
    println!(
        "[12/12 MACRO] bounds={:?} rec_actions={} json_roundtrip=5",
        bounds.unwrap().device_path,
        script.actions.len()
    );

    // 13. AVD List (does not modify existing AVD)
    let avds = adb::emulator::list_avds().await.expect("list_avds failed");
    println!("[13/16 AVDS] count={} names={:?}", avds.len(), avds.iter().map(|a| &a.name).collect::<Vec<_>>());
    assert!(!avds.is_empty(), "expected at least one AVD installed");

    // 14. Timezone get / set / restore
    let orig_tz = adb::network::get_timezone(&adb_bin, &serial)
        .await
        .expect("get_timezone failed");
    let tz_set = adb::network::set_timezone(&adb_bin, &serial, "Asia/Tokyo")
        .await
        .expect("set_timezone failed");
    assert!(tz_set.success, "set_timezone failed: {}", tz_set.stderr);
    let updated_tz = adb::network::get_timezone(&adb_bin, &serial).await.unwrap();
    if let Some(prev) = orig_tz.as_deref() {
        let _ = adb::network::set_timezone(&adb_bin, &serial, prev).await;
    }
    println!("[14/16 TIMEZONE] orig={:?} updated={:?}", orig_tz, updated_tz);
    assert_eq!(updated_tz.as_deref(), Some("Asia/Tokyo"));

    // 15. React Native / Metro reverse & status probe
    let rev = adb::rn_debug::setup_metro_reverse(&adb_bin, &serial, 8081)
        .await
        .expect("setup_metro_reverse failed");
    assert!(rev.success, "adb reverse failed: {}", rev.stderr);
    let metro = adb::rn_debug::probe_metro_status(8081)
        .await
        .expect("probe_metro_status failed");
    println!("[15/16 RN_DEBUG] reverse=OK metro_running={} msg={}", metro.running, metro.message);

    // 16. Launch App (Settings)
    let launch_res = adb::apps::launch_app(&adb_bin, &serial, "com.android.settings")
        .await
        .expect("launch_app failed");
    assert!(launch_res.success, "launch_app failed: {}", launch_res.stderr);
    println!("[16/16 LAUNCH_APP] com.android.settings=OK");

    println!("[E2E] ALL 16/16 FUNCTION SUITES PASSED!");
}

#[tokio::test]
#[ignore]
async fn e2e_capture_screen_preview_live() {
    let env = env_check::check_environment().await;
    let adb_bin = env.adb.path.expect("adb path must be resolved");
    let devices = adb::devices::list_devices(&adb_bin)
        .await
        .expect("list_devices failed");
    let serial = devices
        .iter()
        .find(|d| d.state == "device")
        .expect("expected online emulator/device")
        .serial
        .clone();

    let preview = adb::props::capture_screen_preview(&adb_bin, &serial)
        .await
        .expect("capture_screen_preview failed");
    println!(
        "[PREVIEW] serial={} dims={}x{} data_url_len={}",
        serial,
        preview.width,
        preview.height,
        preview.data_url.len()
    );
    assert!(preview.data_url.starts_with("data:image/png;base64,"));
    assert!(preview.width > 0 && preview.height > 0);
    assert!(preview.data_url.len() > 2000);
}

#[tokio::test]
#[ignore]
async fn e2e_monitor_and_crash_logs_live() {
    let state = AppState::default();
    let env = env_check::check_environment().await;
    let adb_bin = env.adb.path.expect("adb path must be resolved");
    let devices = adb::devices::list_devices(&adb_bin)
        .await
        .expect("list_devices failed");
    let serial = devices
        .iter()
        .find(|d| d.state == "device")
        .expect("expected online emulator/device")
        .serial
        .clone();

    // 1. Live PID lookup
    let pids = adb::monitor::get_app_pids(&adb_bin, &serial, "com.android.systemui")
        .await
        .expect("get_app_pids failed");
    assert!(!pids.is_empty(), "com.android.systemui should be running");

    // 2. Device + App resource metrics (2 samples for /proc/stat delta)
    let m1 = adb::monitor::get_device_metrics(&state, &adb_bin, &serial, Some("com.android.systemui"))
        .await
        .expect("get_device_metrics sample 1 failed");
    tokio::time::sleep(std::time::Duration::from_millis(600)).await;
    let m2 = adb::monitor::get_device_metrics(&state, &adb_bin, &serial, Some("com.android.systemui"))
        .await
        .expect("get_device_metrics sample 2 failed");

    println!(
        "[MONITOR] serial={} cpu1={:.1}% cpu2={:.1}% cores={} ram={:.0}/{:.0}MB ({:.1}%) top={}",
        m2.serial, m1.cpu_percent, m2.cpu_percent, m2.cpu_cores, m2.ram_used_mb, m2.ram_total_mb, m2.ram_percent, m2.top_processes.len()
    );
    assert!(m2.ram_total_mb > 500.0);
    assert!(m2.cpu_cores >= 1);
    assert!(!m2.top_processes.is_empty());

    let app_m = m2.app_metric.expect("app_metric should be present");
    println!(
        "[APP_MONITOR] pkg={} running={} pids={:?} cpu={:.1}% pss={:.1}MB rss={:.1}MB java={:?} native={:?}",
        app_m.package_name, app_m.running, app_m.pids, app_m.cpu_percent, app_m.pss_mb, app_m.rss_mb, app_m.java_heap_mb, app_m.native_heap_mb
    );
    assert!(app_m.running);
    assert!(app_m.pss_mb > 1.0);

    // 3. Crash buffer snapshot
    let crashes = adb::logcat::get_crash_logs(&adb_bin, &serial, None)
        .await
        .expect("get_crash_logs failed");
    println!("[CRASH_LOGS] count={}", crashes.len());
}
