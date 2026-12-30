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
