use crate::adb;
use crate::env_check;
use crate::models::*;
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

// ---------------- Connection Troubleshooter ----------------

#[tauri::command]
pub async fn restart_adb_server(state: State<'_, AppState>) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::troubleshoot::restart_adb_server(&adb_bin).await
}

#[tauri::command]
pub async fn diagnose_connection(
    state: State<'_, AppState>,
    mode: String,
    target: Option<String>,
) -> Result<TroubleshootReport, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::troubleshoot::diagnose_connection(&adb_bin, &mode, target.as_deref()).await
}

#[tauri::command]
pub async fn reset_usb_tcpip(
    state: State<'_, AppState>,
    serial: String,
    port: Option<u16>,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::troubleshoot::reset_usb_tcpip(&adb_bin, &serial, port.unwrap_or(5555)).await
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
