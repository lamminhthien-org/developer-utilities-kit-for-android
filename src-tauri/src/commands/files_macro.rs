use crate::adb;
use crate::macro_engine;
use crate::models::*;
use tauri::{AppHandle, State};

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

// ============================================================
// Device File Explorer & App Sandbox Commands
// ============================================================

#[tauri::command]
pub async fn list_device_files(
    state: State<'_, AppState>,
    serial: String,
    path: String,
    package_name: Option<String>,
) -> Result<adb::files::FileListResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::files::list_device_files(&adb_bin, &serial, &path, package_name.as_deref()).await
}

#[tauri::command]
pub async fn read_device_file_preview(
    state: State<'_, AppState>,
    serial: String,
    path: String,
    package_name: Option<String>,
    max_bytes: Option<usize>,
) -> Result<adb::files::FilePreviewResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::files::read_device_file_preview(
        &adb_bin,
        &serial,
        &path,
        package_name.as_deref(),
        max_bytes,
    )
    .await
}

#[tauri::command]
pub async fn pull_device_file(
    state: State<'_, AppState>,
    serial: String,
    remote_path: String,
    local_path: String,
    package_name: Option<String>,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::files::pull_device_file(
        &adb_bin,
        &serial,
        &remote_path,
        &local_path,
        package_name.as_deref(),
    )
    .await
}

#[tauri::command]
pub async fn push_device_file(
    state: State<'_, AppState>,
    serial: String,
    local_path: String,
    remote_path: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::files::push_device_file(&adb_bin, &serial, &local_path, &remote_path).await
}

#[tauri::command]
pub async fn delete_device_file(
    state: State<'_, AppState>,
    serial: String,
    remote_path: String,
    package_name: Option<String>,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::files::delete_device_file(&adb_bin, &serial, &remote_path, package_name.as_deref()).await
}
