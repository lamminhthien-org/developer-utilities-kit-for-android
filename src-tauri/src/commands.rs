use crate::adb;
use crate::env_check;
use crate::macro_engine;
use crate::models::*;
use crate::scrcpy;
use tauri::{AppHandle, State};

// ---------------- Environment ----------------

#[tauri::command]
pub async fn check_environment(state: State<'_, AppState>) -> Result<EnvStatus, String> {
    let status = env_check::check_environment().await;
    if let Some(p) = &status.adb.path {
        *state.adb_path.lock().await = Some(p.clone());
    }
    if let Some(p) = &status.scrcpy.path {
        *state.scrcpy_path.lock().await = Some(p.clone());
    }
    Ok(status)
}

#[tauri::command]
pub async fn resolve_binary(tool: String) -> Result<Option<String>, String> {
    Ok(env_check::resolve_binary(&tool))
}

// ---------------- Devices ----------------

#[tauri::command]
pub async fn list_devices(state: State<'_, AppState>) -> Result<Vec<DeviceInfo>, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::devices::list_devices(&adb_bin).await
}

#[tauri::command]
pub async fn get_device_info(
    state: State<'_, AppState>,
    serial: String,
) -> Result<DeviceInfo, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::devices::get_device_details(&adb_bin, &serial, "device").await
}

#[tauri::command]
pub async fn start_device_tracker(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::devices::spawn_device_tracker(app, adb_bin);
    Ok(())
}

// ---------------- Wireless & QR ----------------

#[tauri::command]
pub async fn wifi_connect(
    state: State<'_, AppState>,
    address: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::devices::wifi_connect(&adb_bin, &address).await
}

#[tauri::command]
pub async fn wifi_disconnect(
    state: State<'_, AppState>,
    address: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::devices::wifi_disconnect(&adb_bin, &address).await
}

#[tauri::command]
pub async fn wifi_pair(
    state: State<'_, AppState>,
    address: String,
    code: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::devices::wifi_pair(&adb_bin, &address, &code).await
}

#[tauri::command]
pub async fn generate_wifi_qr() -> Result<WifiQrPayload, String> {
    adb::wifi_qr::generate_wifi_qr()
}

#[tauri::command]
pub async fn list_mdns_services(state: State<'_, AppState>) -> Result<Vec<MdnsService>, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::wifi_qr::list_mdns_services(&adb_bin).await
}

#[tauri::command]
pub async fn start_wifi_qr_watcher(
    app: AppHandle,
    state: State<'_, AppState>,
    service_name: String,
    password: String,
) -> Result<(), String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::wifi_qr::start_qr_watcher(app, &state, adb_bin, service_name, password).await
}

#[tauri::command]
pub async fn stop_wifi_qr_watcher(state: State<'_, AppState>) -> Result<(), String> {
    adb::wifi_qr::stop_qr_watcher(&state).await;
    Ok(())
}

// ---------------- Display, Keys & Media ----------------

#[tauri::command]
pub async fn get_display_info(
    state: State<'_, AppState>,
    serial: String,
) -> Result<DisplayInfo, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::props::get_display_info(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_resolution(
    state: State<'_, AppState>,
    serial: String,
    size: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::props::set_resolution(&adb_bin, &serial, &size).await
}

#[tauri::command]
pub async fn set_density(
    state: State<'_, AppState>,
    serial: String,
    density: Option<i32>,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::props::set_density(&adb_bin, &serial, density).await
}

// ---------------- Screen Simulator ----------------

#[tauri::command]
pub async fn get_screen_sim_state(
    state: State<'_, AppState>,
    serial: String,
) -> Result<ScreenSimState, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::screen_sim::get_screen_sim_state(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn apply_screen_config(
    state: State<'_, AppState>,
    serial: String,
    width: Option<i32>,
    height: Option<i32>,
    density: Option<i32>,
    cutout_overlay: Option<String>,
) -> Result<ScreenSimApplyResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::screen_sim::apply_screen_config(
        &adb_bin,
        &serial,
        width,
        height,
        density,
        cutout_overlay.as_deref(),
    )
    .await
}

#[tauri::command]
pub async fn set_cutout_overlay(
    state: State<'_, AppState>,
    serial: String,
    overlay_package: Option<String>,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::screen_sim::set_cutout_overlay(&adb_bin, &serial, overlay_package.as_deref()).await
}

#[tauri::command]
pub async fn reset_screen_config(
    state: State<'_, AppState>,
    serial: String,
) -> Result<ScreenSimApplyResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::screen_sim::reset_screen_config(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn send_keyevent(
    state: State<'_, AppState>,
    serial: String,
    keycode: i32,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::props::send_keyevent(&adb_bin, &serial, keycode).await
}

#[tauri::command]
pub async fn take_screenshot(
    state: State<'_, AppState>,
    serial: String,
    save_path: Option<String>,
) -> Result<String, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::props::take_screenshot(&adb_bin, &serial, save_path.as_deref()).await
}

#[tauri::command]
pub async fn capture_screen_preview(
    state: State<'_, AppState>,
    serial: String,
) -> Result<ScreenPreview, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::props::capture_screen_preview(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn record_screen_clip(
    state: State<'_, AppState>,
    serial: String,
    duration_secs: u32,
    save_path: Option<String>,
) -> Result<String, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::props::record_screen_clip(&adb_bin, &serial, duration_secs, save_path.as_deref()).await
}

#[tauri::command]
pub async fn run_shell_command(
    state: State<'_, AppState>,
    serial: String,
    command: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::client::run_adb_shell(&adb_bin, &serial, &command).await
}

// ---------------- Scrcpy ----------------

#[tauri::command]
pub async fn build_scrcpy_args(config: ScrcpyConfig) -> Result<Vec<String>, String> {
    Ok(scrcpy::build_args(&config))
}

#[tauri::command]
pub async fn launch_scrcpy(
    state: State<'_, AppState>,
    config: ScrcpyConfig,
) -> Result<ScrcpySession, String> {
    let scrcpy_bin = scrcpy::get_scrcpy_path(&state).await?;
    scrcpy::launch(&state, &scrcpy_bin, &config).await
}

#[tauri::command]
pub async fn stop_scrcpy(state: State<'_, AppState>, serial: String) -> Result<bool, String> {
    scrcpy::stop(&state, &serial).await
}

#[tauri::command]
pub async fn list_scrcpy_sessions(
    state: State<'_, AppState>,
) -> Result<Vec<ScrcpySession>, String> {
    Ok(scrcpy::list_sessions(&state).await)
}

// ---------------- Apps (APK Manager) ----------------

#[tauri::command]
pub async fn list_apps(
    state: State<'_, AppState>,
    serial: String,
    include_system: bool,
) -> Result<Vec<AppPackage>, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::apps::list_apps(&adb_bin, &serial, include_system).await
}

#[tauri::command]
pub async fn install_apk(
    state: State<'_, AppState>,
    serial: String,
    apk_path: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::apps::install_apk(&adb_bin, &serial, &apk_path).await
}

#[tauri::command]
pub async fn uninstall_app(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::apps::uninstall_app(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn clear_app_data(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::apps::clear_app_data(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn force_stop_app(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::apps::force_stop_app(&adb_bin, &serial, &package_name).await
}

// ---------------- Network & GPS ----------------

#[tauri::command]
pub async fn get_network_state(
    state: State<'_, AppState>,
    serial: String,
) -> Result<NetworkState, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::get_network_state(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_wifi_enabled(
    state: State<'_, AppState>,
    serial: String,
    enabled: bool,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::set_wifi_enabled(&adb_bin, &serial, enabled).await
}

#[tauri::command]
pub async fn set_data_enabled(
    state: State<'_, AppState>,
    serial: String,
    enabled: bool,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::set_data_enabled(&adb_bin, &serial, enabled).await
}

#[tauri::command]
pub async fn set_airplane_mode(
    state: State<'_, AppState>,
    serial: String,
    enabled: bool,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::set_airplane_mode(&adb_bin, &serial, enabled).await
}

#[tauri::command]
pub async fn set_http_proxy(
    state: State<'_, AppState>,
    serial: String,
    proxy: Option<String>,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::set_http_proxy(&adb_bin, &serial, proxy.as_deref()).await
}

#[tauri::command]
pub async fn set_mock_gps(
    state: State<'_, AppState>,
    serial: String,
    location: GpsLocation,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::set_mock_gps(&adb_bin, &serial, &location).await
}

#[tauri::command]
pub async fn get_network_throttle(
    state: State<'_, AppState>,
    serial: String,
) -> Result<crate::models::NetworkThrottleStatus, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::get_network_throttle(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_network_throttle(
    state: State<'_, AppState>,
    serial: String,
    speed: Option<String>,
    delay: Option<String>,
) -> Result<crate::models::NetworkThrottleStatus, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::set_network_throttle(
        &adb_bin,
        &serial,
        speed.as_deref(),
        delay.as_deref(),
    )
    .await
}

#[tauri::command]
pub async fn reset_network_throttle(
    state: State<'_, AppState>,
    serial: String,
) -> Result<crate::models::NetworkThrottleStatus, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::reset_network_throttle(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn start_network_drop_sim(
    app: AppHandle,
    state: State<'_, AppState>,
    config: crate::models::NetworkDropConfig,
) -> Result<(), String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::start_network_drop_sim(app, &state, adb_bin, config).await
}

#[tauri::command]
pub async fn stop_network_drop_sim(state: State<'_, AppState>) -> Result<(), String> {
    adb::network::stop_network_drop_sim(&state).await;
    Ok(())
}

// ---------------- Macro Engine ----------------

#[tauri::command]
pub async fn start_macro_recording(
    state: State<'_, AppState>,
    serial: String,
) -> Result<(), String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    macro_engine::recorder::start_recording(&state, &adb_bin, &serial).await
}

#[tauri::command]
pub async fn stop_macro_recording(
    state: State<'_, AppState>,
    name: Option<String>,
) -> Result<MacroScript, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    macro_engine::recorder::stop_recording(&state, &adb_bin, name).await
}

#[tauri::command]
pub async fn play_macro(
    app: AppHandle,
    state: State<'_, AppState>,
    config: MacroPlaybackConfig,
) -> Result<(), String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    macro_engine::player::play_macro(app, &state, adb_bin, config).await
}

#[tauri::command]
pub async fn stop_macro_playback(state: State<'_, AppState>) -> Result<(), String> {
    macro_engine::player::stop_playback(&state).await;
    Ok(())
}

#[tauri::command]
pub async fn parse_getevent_sample(
    raw_log: String,
    screen_width: i32,
    screen_height: i32,
    max_x: i32,
    max_y: i32,
) -> Result<Vec<MacroAction>, String> {
    Ok(macro_engine::parser::parse_getevent_log(
        &raw_log,
        screen_width,
        screen_height,
        max_x,
        max_y,
    ))
}

#[tauri::command]
pub async fn save_macro_json(path: String, script: MacroScript) -> Result<String, String> {
    let json = serde_json::to_string_pretty(&script).map_err(|e| e.to_string())?;
    tokio::fs::write(&path, json)
        .await
        .map_err(|e| format!("Failed to save macro: {e}"))?;
    Ok(path)
}

#[tauri::command]
pub async fn load_macro_json(path: String) -> Result<MacroScript, String> {
    let content = tokio::fs::read_to_string(&path)
        .await
        .map_err(|e| format!("Failed to read macro: {e}"))?;
    serde_json::from_str(&content).map_err(|e| format!("Invalid macro JSON: {e}"))
}

// ---------------- Timezone ----------------

#[tauri::command]
pub async fn get_timezone(
    state: State<'_, AppState>,
    serial: String,
) -> Result<Option<String>, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::get_timezone(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_timezone(
    state: State<'_, AppState>,
    serial: String,
    timezone: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::network::set_timezone(&adb_bin, &serial, &timezone).await
}

// ---------------- Emulator / AVD Management ----------------

#[tauri::command]
pub async fn list_avds() -> Result<Vec<AvdInfo>, String> {
    adb::emulator::list_avds().await
}

#[tauri::command]
pub async fn launch_avd(
    name: String,
    wipe_data: bool,
    cold_boot: bool,
) -> Result<CommandResult, String> {
    adb::emulator::launch_avd(&name, wipe_data, cold_boot).await
}

#[tauri::command]
pub async fn clone_avd(source_name: String, new_name: String) -> Result<AvdInfo, String> {
    adb::emulator::clone_avd(&source_name, &new_name).await
}

#[tauri::command]
pub async fn wipe_avd(name: String) -> Result<CommandResult, String> {
    adb::emulator::wipe_avd(&name).await
}

#[tauri::command]
pub async fn delete_avd(name: String) -> Result<CommandResult, String> {
    adb::emulator::delete_avd(&name).await
}

// ---------------- React Native / Metro Debug ----------------

#[tauri::command]
pub async fn start_rn_log_capture(
    app: AppHandle,
    state: State<'_, AppState>,
    serial: String,
    filter: Option<String>,
) -> Result<(), String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::rn_debug::start_log_capture(app, &state, adb_bin, serial, filter).await
}

#[tauri::command]
pub async fn stop_rn_log_capture(state: State<'_, AppState>) -> Result<(), String> {
    adb::rn_debug::stop_log_capture(&state).await;
    Ok(())
}

#[tauri::command]
pub async fn clear_device_logs(
    state: State<'_, AppState>,
    serial: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::rn_debug::clear_device_logs(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn setup_metro_reverse(
    state: State<'_, AppState>,
    serial: String,
    port: u16,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::rn_debug::setup_metro_reverse(&adb_bin, &serial, port).await
}

#[tauri::command]
pub async fn probe_metro_status(port: u16) -> Result<MetroStatus, String> {
    adb::rn_debug::probe_metro_status(port).await
}

#[tauri::command]
pub async fn launch_app_package(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::apps::launch_app(&adb_bin, &serial, &package_name).await
}

// ---------------- Monitor & Logcat / Shell ----------------

#[tauri::command]
pub async fn get_device_metrics(
    state: State<'_, AppState>,
    serial: String,
    package_name: Option<String>,
) -> Result<DeviceMetrics, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::monitor::get_device_metrics(&state, &adb_bin, &serial, package_name.as_deref()).await
}

#[tauri::command]
pub async fn get_app_pids(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<Vec<u32>, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::monitor::get_app_pids(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn start_logcat_stream(
    app: AppHandle,
    state: State<'_, AppState>,
    config: LogcatConfig,
) -> Result<(), String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::logcat::start_logcat_stream(app, &state, adb_bin, config).await
}

#[tauri::command]
pub async fn stop_logcat_stream(state: State<'_, AppState>) -> Result<(), String> {
    adb::logcat::stop_logcat_stream(&state).await;
    Ok(())
}

#[tauri::command]
pub async fn get_crash_logs(
    state: State<'_, AppState>,
    serial: String,
    package_name: Option<String>,
) -> Result<Vec<LogcatEntry>, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::logcat::get_crash_logs(&adb_bin, &serial, package_name).await
}

#[tauri::command]
pub async fn open_external_shell(
    state: State<'_, AppState>,
    serial: String,
) -> Result<(), String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::logcat::open_external_shell(&adb_bin, &serial)
}

// ============================================================
// Built-in Network Capture Proxy Commands
// ============================================================

#[tauri::command]
pub async fn get_proxy_status(
    state: State<'_, AppState>,
) -> Result<crate::models::ProxyStatus, String> {
    Ok(crate::proxy::get_proxy_status(
        state.proxy_runtime.clone(),
        state.proxy_entries.clone(),
    )
    .await)
}

#[tauri::command]
pub async fn start_proxy_server(
    app: AppHandle,
    state: State<'_, AppState>,
    port: u16,
) -> Result<crate::models::ProxyStatus, String> {
    crate::proxy::start_proxy_server(
        app,
        state.proxy_runtime.clone(),
        state.proxy_entries.clone(),
        port,
    )
    .await
}

#[tauri::command]
pub async fn stop_proxy_server(state: State<'_, AppState>) -> Result<(), String> {
    crate::proxy::stop_proxy_server(state.proxy_runtime.clone()).await
}

#[tauri::command]
pub async fn get_proxy_entries(
    state: State<'_, AppState>,
) -> Result<Vec<crate::models::ProxyCaptureEntry>, String> {
    let guard = state.proxy_entries.lock().await;
    Ok(guard.iter().cloned().collect())
}

#[tauri::command]
pub async fn clear_proxy_entries(state: State<'_, AppState>) -> Result<(), String> {
    let mut guard = state.proxy_entries.lock().await;
    guard.clear();
    Ok(())
}

#[tauri::command]
pub async fn detect_external_proxy_tools(
    state: State<'_, AppState>,
) -> Result<crate::models::ExternalProxyTools, String> {
    Ok(crate::proxy::external::detect_external_proxy_tools(state.mitm_port.clone()).await)
}

#[tauri::command]
pub async fn push_ca_cert_to_device(
    state: State<'_, AppState>,
    serial: String,
    cert_path: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    crate::proxy::external::push_ca_cert_to_device(&adb_bin, &serial, &cert_path).await
}

#[tauri::command]
pub async fn start_mitmproxy_capture(
    app: AppHandle,
    state: State<'_, AppState>,
    port: u16,
) -> Result<crate::models::ExternalProxyTools, String> {
    crate::proxy::external::start_mitmproxy_capture(
        app,
        state.proxy_entries.clone(),
        state.mitm_stop_tx.clone(),
        state.mitm_port.clone(),
        port,
    )
    .await
}

#[tauri::command]
pub async fn stop_mitmproxy_capture(state: State<'_, AppState>) -> Result<(), String> {
    crate::proxy::external::stop_mitmproxy_capture(
        state.mitm_stop_tx.clone(),
        state.mitm_port.clone(),
    )
    .await
}

// ============================================================
// Event Log & ADB Command Log Commands
// ============================================================

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn get_event_logs(
    limit: Option<usize>,
    category: Option<String>,
    search: Option<String>,
    success_only: Option<bool>,
    failed_only: Option<bool>,
    serial: Option<String>,
    days: Option<u32>,
) -> Result<Vec<crate::event_log::EventLogEntry>, String> {
    let filter = crate::event_log::EventLogFilter {
        limit,
        category,
        search,
        success_only: success_only.unwrap_or(false),
        failed_only: failed_only.unwrap_or(false),
        serial,
        days,
    };
    Ok(crate::event_log::global().query(&filter))
}

#[tauri::command]
pub async fn get_event_log_stats() -> Result<crate::event_log::EventLogStats, String> {
    Ok(crate::event_log::global().stats())
}

#[tauri::command]
pub async fn export_event_logs_gzip(
    save_path: Option<String>,
    days: Option<u32>,
    category: Option<String>,
    search: Option<String>,
    serial: Option<String>,
) -> Result<crate::event_log::EventLogExportResult, String> {
    let filter = crate::event_log::EventLogFilter {
        limit: None,
        category,
        search,
        success_only: false,
        failed_only: false,
        serial,
        days,
    };
    crate::event_log::global().export_gzip(save_path, &filter)
}

#[tauri::command]
pub async fn clear_event_logs() -> Result<crate::event_log::EventLogStats, String> {
    Ok(crate::event_log::global().clear())
}

#[tauri::command]
pub async fn record_app_event(
    category: String,
    action: String,
    command: String,
    message: Option<String>,
    success: Option<bool>,
    serial: Option<String>,
) -> Result<crate::event_log::EventLogEntry, String> {
    let ok = success.unwrap_or(true);
    let msg = message.unwrap_or_default();
    let entry = crate::event_log::record(
        &category,
        &action,
        serial,
        command,
        Vec::new(),
        if ok { &msg } else { "" },
        if ok { "" } else { &msg },
        Some(if ok { 0 } else { 1 }),
        ok,
        0,
        None,
    );
    Ok(entry)
}
