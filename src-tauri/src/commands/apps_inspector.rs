use crate::adb;
use crate::models::*;
use tauri::State;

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

#[tauri::command]
pub async fn launch_app_package(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::apps::launch_app(&adb_bin, &serial, &package_name).await
}

// ============================================================
// Deep Link & Intent Tester Commands
// ============================================================

#[tauri::command]
pub async fn send_intent(
    state: State<'_, AppState>,
    serial: String,
    req: adb::intents::IntentRequest,
) -> Result<adb::intents::IntentExecResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::intents::send_intent(&adb_bin, &serial, &req).await
}

#[tauri::command]
pub async fn get_app_links(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<adb::intents::AppLinkInfo, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::intents::get_app_links(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn verify_app_links(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::intents::verify_app_links(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn get_top_activity(
    state: State<'_, AppState>,
    serial: String,
) -> Result<adb::intents::TopActivityInfo, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::intents::get_top_activity(&adb_bin, &serial).await
}

// ============================================================
// UI Layout & Hierarchy Inspector Commands
// ============================================================

#[tauri::command]
pub async fn capture_ui_snapshot(
    state: State<'_, AppState>,
    serial: String,
) -> Result<adb::ui_inspector::UiSnapshot, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::ui_inspector::capture_ui_snapshot(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn tap_point(
    state: State<'_, AppState>,
    serial: String,
    x: i32,
    y: i32,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::ui_inspector::tap_point(&adb_bin, &serial, x, y).await
}

#[tauri::command]
pub async fn get_ui_debug_flags(
    state: State<'_, AppState>,
    serial: String,
) -> Result<adb::ui_inspector::UiDebugFlags, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::ui_inspector::get_ui_debug_flags(&adb_bin, &serial).await
}

#[tauri::command]
pub async fn set_layout_bounds(
    state: State<'_, AppState>,
    serial: String,
    enabled: bool,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::ui_inspector::set_layout_bounds(&adb_bin, &serial, enabled).await
}

#[tauri::command]
pub async fn set_gpu_overdraw(
    state: State<'_, AppState>,
    serial: String,
    mode: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::ui_inspector::set_gpu_overdraw(&adb_bin, &serial, &mode).await
}

// ============================================================
// App Permissions & AppOps Commands
// ============================================================

#[tauri::command]
pub async fn get_app_permissions(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<adb::permissions::AppPermissionsSnapshot, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::permissions::get_app_permissions(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn set_runtime_permission(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
    permission: String,
    grant: bool,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::permissions::set_runtime_permission(&adb_bin, &serial, &package_name, &permission, grant)
        .await
}

#[tauri::command]
pub async fn reset_app_permissions(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::permissions::reset_app_permissions(&adb_bin, &serial, &package_name).await
}

#[tauri::command]
pub async fn set_app_op(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
    op: String,
    mode: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::permissions::set_app_op(&adb_bin, &serial, &package_name, &op, &mode).await
}

#[tauri::command]
pub async fn reset_app_ops(
    state: State<'_, AppState>,
    serial: String,
    package_name: String,
) -> Result<CommandResult, String> {
    let adb_bin = adb::client::get_adb_path(&state).await?;
    adb::permissions::reset_app_ops(&adb_bin, &serial, &package_name).await
}

// ============================================================
// Bundled PaddleOCR / RapidOCR (ONNX)
// ============================================================

#[tauri::command]
pub async fn get_ocr_status(app: tauri::AppHandle) -> Result<crate::ocr::OcrStatus, String> {
    Ok(crate::ocr::get_status(Some(&app)))
}

#[tauri::command]
pub async fn run_ocr_on_snapshot(
    app: tauri::AppHandle,
    image_data_url: String,
    model: Option<String>,
) -> Result<crate::ocr::OcrDetectionResult, String> {
    tokio::task::spawn_blocking(move || {
        crate::ocr::run_ocr_on_data_url(Some(&app), &image_data_url, model.as_deref())
    })
    .await
    .map_err(|e| format!("OCR task failed: {e}"))?
}
