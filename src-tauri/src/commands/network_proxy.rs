use crate::adb;
use crate::models::*;
use tauri::{AppHandle, State};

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
