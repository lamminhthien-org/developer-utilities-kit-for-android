use std::time::{Duration, Instant};

use developer_utilities_kit_for_android_lib::adb::network::{
    get_network_state, get_network_throttle, reset_network_throttle, set_airplane_mode,
    set_network_throttle,
};

#[tokio::test]
#[ignore = "requires a running Android emulator (emulator-5554)"]
async fn e2e_network_throttle_and_disconnect_reconnect() {
    let adb_bin = "adb";
    let serial = std::env::var("ANDROID_SERIAL").unwrap_or_else(|_| "emulator-5554".to_string());

    println!("=== 1. Baseline emulator network throttle status ===");
    let baseline = get_network_throttle(adb_bin, &serial)
        .await
        .expect("get_network_throttle baseline failed");
    assert!(baseline.is_emulator);
    assert!(baseline.supported);
    println!("Baseline: dl={:?} bps, ul={:?} bps, lat={:?}-{:?} ms",
        baseline.download_bps, baseline.upload_bps, baseline.min_latency_ms, baseline.max_latency_ms);

    println!("=== 2. Apply EDGE speed + EDGE latency throttle ===");
    let throttled = set_network_throttle(adb_bin, &serial, Some("edge"), Some("edge"))
        .await
        .expect("set_network_throttle edge failed");
    println!("Throttled (EDGE): dl={:?} bps, ul={:?} bps, lat={:?}-{:?} ms",
        throttled.download_bps, throttled.upload_bps, throttled.min_latency_ms, throttled.max_latency_ms);
    assert!(
        throttled.download_bps.unwrap_or(0) > 0,
        "Expected download speed > 0 bps when throttled to edge, got {:?}",
        throttled.download_bps
    );
    assert!(
        throttled.max_latency_ms.unwrap_or(0) > 0,
        "Expected max latency > 0 ms when delayed to edge, got {:?}",
        throttled.max_latency_ms
    );

    println!("=== 3. Reset throttle back to full speed / 0 ms latency ===");
    let reset = reset_network_throttle(adb_bin, &serial)
        .await
        .expect("reset_network_throttle failed");
    println!("Reset: dl={:?} bps, ul={:?} bps, lat={:?}-{:?} ms",
        reset.download_bps, reset.upload_bps, reset.min_latency_ms, reset.max_latency_ms);
    assert_eq!(reset.download_bps, Some(0));
    assert_eq!(reset.upload_bps, Some(0));
    assert_eq!(reset.min_latency_ms, Some(0));
    assert_eq!(reset.max_latency_ms, Some(0));

    println!("=== 4. Sudden disconnect (2.5s Airplane Mode) & auto-reconnect ===");
    let t0 = Instant::now();
    let off_res = set_airplane_mode(adb_bin, &serial, true)
        .await
        .expect("set_airplane_mode(true) failed");
    assert!(off_res.success, "airplane mode enable failed: {}", off_res.stderr);

    let mid_state = get_network_state(adb_bin, &serial)
        .await
        .expect("get_network_state during drop failed");
    println!("During drop: airplane_mode={:?}", mid_state.airplane_mode);
    assert_eq!(mid_state.airplane_mode, Some(true));

    tokio::time::sleep(Duration::from_millis(2500)).await;

    let on_res = set_airplane_mode(adb_bin, &serial, false)
        .await
        .expect("set_airplane_mode(false) failed");
    assert!(on_res.success, "airplane mode disable failed: {}", on_res.stderr);

    let final_state = get_network_state(adb_bin, &serial)
        .await
        .expect("get_network_state after reconnect failed");
    println!(
        "After reconnect ({} ms): airplane_mode={:?}, wifi_enabled={:?}",
        t0.elapsed().as_millis(),
        final_state.airplane_mode,
        final_state.wifi_enabled
    );
    assert_eq!(final_state.airplane_mode, Some(false));

    println!("=== E2E PASSED ===");
}
