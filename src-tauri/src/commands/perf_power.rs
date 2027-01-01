use crate::adb;
use crate::models::*;
use tauri::State;

// ============================================================
// Performance, Jank & Exit-Info Profiler Commands
// ============================================================

#[tauri::command]
pub async fn get_app_exit_info(
    state: State<'_, AppState>,
    serial: String,
    package_name: Option<String>,
) -> Result<Vec<adb::perf::AppExitReason>, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::perf::get_app_exit_info(&adb_bin, &serial, package_name.as_deref()).await
}

#[tauri::command]
pub async fn get_gfx_info(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<adb::perf::GfxInfoSummary, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::perf::get_gfx_info(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn reset_gfx_info(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::perf::reset_gfx_info(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn capture_perfetto_trace(
    state: State<'_, AppState>,
    serial: String,
    duration_secs: u64,
    save_path: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::perf::capture_perfetto_trace(&adb_bin, &serial, duration_secs, &save_path).await
}

#[tauri::command]
pub async fn capture_bugreport(
    state: State<'_, AppState>,
    serial: String,
    save_path: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::perf::capture_bugreport(&adb_bin, &serial, &save_path).await
}

#[tauri::command]
pub async fn get_perf_render_flags(
    state: State<'_, AppState>,
    serial: String,
) -> Result<adb::perf::PerfRenderFlags, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::perf::get_perf_render_flags(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_perf_render_flags(
    state: State<'_, AppState>,
    serial: String,
    overdraw: Option<String>,
    profile_mode: Option<String>,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::perf::set_perf_render_flags(
        &adb_bin,
        &serial,
        overdraw.as_deref(),
        profile_mode.as_deref(),
    )
    .await
}

// ============================================================
// Power, Doze & Dev Options Simulator Commands
// ============================================================

#[tauri::command]
pub async fn get_battery_status(
    state: State<'_, AppState>,
    serial: String,
) -> Result<adb::power_dev::BatteryStatus, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::get_battery_status(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_battery_simulation(
    state: State<'_, AppState>,
    serial: String,
    level: Option<i32>,
    charging: Option<bool>,
    temp_tenths_c: Option<i32>,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::set_battery_simulation(&adb_bin, &serial, level, charging, temp_tenths_c).await
}

#[tauri::command]
pub async fn reset_battery_simulation(
    state: State<'_, AppState>,
    serial: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::reset_battery_simulation(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn get_doze_status(
    state: State<'_, AppState>,
    serial: String,
) -> Result<adb::power_dev::DozeStatus, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::get_doze_status(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_doze_action(
    state: State<'_, AppState>,
    serial: String,
    action: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::set_doze_action(&adb_bin, &serial, &action).await
}

#[tauri::command]
pub async fn set_doze_whitelist(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
    add: bool,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::set_doze_whitelist(&adb_bin, &serial, &package_name, add).await
}

#[tauri::command]
pub async fn get_standby_bucket(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<String, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::get_standby_bucket(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn set_standby_bucket(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
    bucket: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::set_standby_bucket(&adb_bin, &serial, &package_name, &bucket).await
}

#[tauri::command]
pub async fn get_dev_options(
    state: State<'_, AppState>,
    serial: String,
) -> Result<adb::power_dev::DevOptionsState, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::get_dev_options(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_animation_scales(
    state: State<'_, AppState>,
    serial: String,
    scale: f64,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::set_animation_scales(&adb_bin, &serial, scale).await
}

#[tauri::command]
pub async fn set_dark_mode(
    state: State<'_, AppState>,
    serial: String,
    mode: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::set_dark_mode(&adb_bin, &serial, &mode).await
}

#[tauri::command]
pub async fn set_font_scale(
    state: State<'_, AppState>,
    serial: String,
    scale: f64,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::set_font_scale(&adb_bin, &serial, scale).await
}

#[tauri::command]
pub async fn set_dev_toggle(
    state: State<'_, AppState>,
    serial: String,
    key: String,
    enabled: bool,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::power_dev::set_dev_toggle(&adb_bin, &serial, &key, enabled).await
}
