use std::time::Duration;

use developer_utilities_kit_for_android_lib::adb;
use developer_utilities_kit_for_android_lib::env_check;
use developer_utilities_kit_for_android_lib::models::AppState;
use developer_utilities_kit_for_android_lib::proxy;

/// Live E2E test for Developer Utilities Kit for Android's built-in HTTP/HTTPS proxy with the YouTube app.
/// Run with:
///   cargo test --manifest-path src-tauri/Cargo.toml --test e2e_proxy_youtube -- --ignored --nocapture
#[tokio::test]
#[ignore]
async fn e2e_youtube_proxy_capture() {
    let state = AppState::default();
    let env = env_check::check_environment().await;
    let adb_bin = env.adb.path.expect("adb must be installed");
    let serial = "emulator-5554".to_string();
    let port: u16 = 18888;
    let proxy_target = format!("10.0.2.2:{port}");

    // 1. Start Developer Utilities Kit for Android's built-in proxy server
    let status = proxy::start_proxy_server_headless(
        state.proxy_runtime.clone(),
        state.proxy_entries.clone(),
        port,
    )
    .await
    .expect("start_proxy_server_headless failed");
    println!(
        "[PROXY STARTED] bind={} lan_ip={} port={}",
        status.bind_addr, status.lan_ip, status.port
    );

    // 2. Point emulator-5554 at our proxy
    let set_res = adb::network::set_http_proxy(&adb_bin, &serial, Some(&proxy_target))
        .await
        .expect("set_http_proxy failed");
    assert!(set_res.success, "Failed to set proxy: {}", set_res.stderr);
    println!("[DEVICE PROXY SET] {serial} -> {proxy_target}");

    // Verify setting applied
    let net = adb::network::get_network_state(&adb_bin, &serial)
        .await
        .expect("get_network_state failed");
    assert_eq!(net.http_proxy.as_deref(), Some(proxy_target.as_str()));

    // 3. Restart & launch YouTube
    let _ = adb::apps::force_stop_app(&adb_bin, &serial, "com.google.android.youtube").await;
    tokio::time::sleep(Duration::from_millis(800)).await;
    let launch_res = adb::client::run_adb_shell(
        &adb_bin,
        &serial,
        "monkey -p com.google.android.youtube -c android.intent.category.LAUNCHER 1",
    )
    .await
    .expect("launch youtube failed");
    println!(
        "[YOUTUBE LAUNCH] success={} msg={}",
        launch_res.success, launch_res.message
    );

    // 4. Wait and collect captured traffic
    tokio::time::sleep(Duration::from_secs(10)).await;

    // 5. Inspect captured entries
    let entries = state.proxy_entries.lock().await.clone();
    println!("[CAPTURED TOTAL] {} entries", entries.len());
    for (i, e) in entries.iter().enumerate() {
        println!(
            "  [{:02}] {:7} {:5} status={:?} enc={} host={}:{} sent={}B recv={}B dur={:?}ms err={:?}",
            i + 1,
            e.method,
            e.protocol.to_uppercase(),
            e.status,
            e.encrypted,
            e.host,
            e.port,
            e.bytes_sent,
            e.bytes_received,
            e.duration_ms,
            e.error
        );
    }

    // 6. Always clean up device proxy and stop server
    let _ = adb::network::set_http_proxy(&adb_bin, &serial, None).await;
    let _ = proxy::stop_proxy_server(state.proxy_runtime.clone()).await;

    let net_after = adb::network::get_network_state(&adb_bin, &serial)
        .await
        .expect("get_network_state after cleanup failed");
    println!(
        "[CLEANUP] device http_proxy={:?} (expected None)",
        net_after.http_proxy
    );
    assert!(net_after.http_proxy.is_none(), "device proxy must be cleared");
}
