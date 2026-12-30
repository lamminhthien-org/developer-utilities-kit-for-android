use droid_deck_lib::adb;
use droid_deck_lib::env_check;
use droid_deck_lib::macro_engine::parser;
use droid_deck_lib::models::{GpsLocation, ScrcpyConfig};
use droid_deck_lib::scrcpy;

/// Live end-to-end test against a running Android emulator or device.
/// Run with:
///   cargo test --manifest-path src-tauri/Cargo.toml --test e2e_emulator -- --ignored --nocapture
#[tokio::test]
#[ignore]
async fn e2e_full_backend_on_live_emulator() {
    // 1. Environment Check
    let env = env_check::check_environment().await;
    println!("[ENV] os={} arch={} ready={}", env.os, env.arch, env.ready);
    println!(
        "[ENV] adb={:?} ({:?}) scrcpy={:?} ({:?})",
        env.adb.version, env.adb.path, env.scrcpy.version, env.scrcpy.path
    );
    assert!(env.adb.installed, "adb must be installed");
    assert!(env.scrcpy.installed, "scrcpy must be installed");
    let adb_bin = env.adb.path.expect("adb path must be resolved");

    // 2. List Devices
    let devices = adb::devices::list_devices(&adb_bin)
        .await
        .expect("list_devices failed");
    println!("[DEVICES] count={}", devices.len());
    for d in &devices {
        println!(
            "  - {} state={} transport={} model={:?} android={:?} sdk={:?} bat={:?}% res={:?} dpi={:?}",
            d.serial,
            d.state,
            d.transport,
            d.model,
            d.android_version,
            d.sdk_int,
            d.battery_level,
            d.resolution,
            d.density
        );
    }
    let dev = devices
        .iter()
        .find(|d| d.state == "device")
        .expect("expected at least one online device/emulator");
    let serial = dev.serial.clone();

    // 3. Display Info + Resolution / DPI override & reset
    let disp = adb::props::get_display_info(&adb_bin, &serial)
        .await
        .expect("get_display_info failed");
    println!("[DISPLAY] before={:?}", disp);
    assert!(disp.physical_size.is_some(), "physical_size should exist");

    let res_set = adb::props::set_resolution(&adb_bin, &serial, "720x1600")
        .await
        .expect("set_resolution failed");
    assert!(res_set.success, "set_resolution should succeed: {}", res_set.stderr);
    let disp_after = adb::props::get_display_info(&adb_bin, &serial)
        .await
        .expect("get_display_info after set failed");
    println!("[DISPLAY] override={:?}", disp_after.override_size);
    assert_eq!(disp_after.override_size.as_deref(), Some("720x1600"));

    let res_reset = adb::props::set_resolution(&adb_bin, &serial, "reset")
        .await
        .expect("reset resolution failed");
    assert!(res_reset.success);

    let dpi_set = adb::props::set_density(&adb_bin, &serial, Some(320))
        .await
        .expect("set_density failed");
    assert!(dpi_set.success);
    let disp_dpi = adb::props::get_display_info(&adb_bin, &serial)
        .await
        .expect("get_display_info after dpi failed");
    println!("[DISPLAY] override_density={:?}", disp_dpi.override_density);
    assert_eq!(disp_dpi.override_density, Some(320));

    let dpi_reset = adb::props::set_density(&adb_bin, &serial, None)
        .await
        .expect("reset density failed");
    assert!(dpi_reset.success);

    // 4. Hardware Keyevent & Screenshot
    let key_res = adb::props::send_keyevent(&adb_bin, &serial, 3) // KEYCODE_HOME
        .await
        .expect("send_keyevent failed");
    assert!(key_res.success);

    let shot_path = format!("/tmp/droiddeck_e2e_{}.png", std::process::id());
    let saved = adb::props::take_screenshot(&adb_bin, &serial, Some(&shot_path))
        .await
        .expect("take_screenshot failed");
    let meta = std::fs::metadata(&saved).expect("screenshot file must exist");
    println!("[SCREENSHOT] saved={} bytes={}", saved, meta.len());
    assert!(meta.len() > 1024, "screenshot should be a non-trivial PNG");
    let header = std::fs::read(&saved).expect("read screenshot");
    assert_eq!(&header[..4], b"\x89PNG", "screenshot must be valid PNG");
    let _ = std::fs::remove_file(&saved);

    // 5. App Manager
    let user_apps = adb::apps::list_apps(&adb_bin, &serial, false)
        .await
        .expect("list_apps (user) failed");
    let all_apps = adb::apps::list_apps(&adb_bin, &serial, true)
        .await
        .expect("list_apps (all) failed");
    println!(
        "[APPS] user_apps={} total_with_system={}",
        user_apps.len(),
        all_apps.len()
    );
    assert!(all_apps.len() >= 10, "expected system apps to be listed");

    // 6. Network State & HTTP Proxy set/clear
    let net = adb::network::get_network_state(&adb_bin, &serial)
        .await
        .expect("get_network_state failed");
    println!("[NETWORK] state={:?}", net);

    let proxy_set = adb::network::set_http_proxy(&adb_bin, &serial, Some("127.0.0.1:8888"))
        .await
        .expect("set_http_proxy failed");
    assert!(proxy_set.success);
    let net_proxy = adb::network::get_network_state(&adb_bin, &serial)
        .await
        .expect("get_network_state after proxy failed");
    println!("[NETWORK] proxy_set={:?}", net_proxy.http_proxy);
    assert_eq!(net_proxy.http_proxy.as_deref(), Some("127.0.0.1:8888"));

    let proxy_clear = adb::network::set_http_proxy(&adb_bin, &serial, None)
        .await
        .expect("clear http_proxy failed");
    assert!(proxy_clear.success);

    // 7. Mock GPS (auto -> emu geo fix on emulator)
    let gps = GpsLocation {
        lat: 10.7769,
        lng: 106.7009,
        altitude: Some(12.0),
        method: "auto".to_string(),
    };
    let gps_res = adb::network::set_mock_gps(&adb_bin, &serial, &gps)
        .await
        .expect("set_mock_gps failed");
    println!("[GPS] result={} msg={}", gps_res.success, gps_res.message);
    assert!(gps_res.success, "mock GPS should succeed on emulator");

    // 8. Wireless QR & mDNS
    let qr = adb::wifi_qr::generate_wifi_qr().expect("generate_wifi_qr failed");
    assert!(qr.qr_string.starts_with("WIFI:T:ADB;S:"));
    assert!(qr.qr_svg.contains("<svg"));
    let mdns = adb::wifi_qr::list_mdns_services(&adb_bin)
        .await
        .expect("list_mdns_services failed");
    println!("[WIFI_QR] service={} mdns_count={}", qr.service_name, mdns.len());

    // 9. Scrcpy args builder
    let args = scrcpy::build_args(&ScrcpyConfig {
        serial: serial.clone(),
        max_size: Some(1080),
        max_fps: Some(60),
        video_bit_rate: Some("8M".to_string()),
        no_audio: true,
        always_on_top: false,
        turn_screen_off: false,
        stay_awake: true,
        show_touches: true,
        borderless: false,
        record_path: None,
        window_title: Some("DroidDeck E2E".to_string()),
    });
    println!("[SCRCPY] args={:?}", args);
    assert!(args.contains(&"--serial".to_string()));
    assert!(args.contains(&serial));

    // 10. Real device getevent -p bounds parsing
    let getevent_p = adb::client::run_adb_shell(&adb_bin, &serial, "getevent -p")
        .await
        .expect("getevent -p failed");
    let bounds = parser::parse_touch_bounds(&getevent_p.stdout);
    println!("[MACRO] real touch bounds={:?}", bounds);
    assert!(bounds.is_some(), "expected touchscreen bounds from emulator");

    println!("[E2E] ALL CHECKS PASSED!");
}
