use crate::adb;
use crate::models::*;
use tauri::{AppHandle, State};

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
