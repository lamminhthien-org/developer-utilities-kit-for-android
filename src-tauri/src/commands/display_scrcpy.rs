use crate::adb;
use crate::models::*;
use crate::scrcpy;
use tauri::State;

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
