pub mod adb;
pub mod commands;
pub mod env_check;
pub mod event_log;
pub mod macro_engine;
pub mod models;
pub mod ocr;
pub mod proxy;
pub mod scrcpy;

use models::AppState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(AppState::default())
        .setup(|app| {
            event_log::set_app_handle(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Env
            commands::check_environment,
            commands::resolve_binary,
            // Devices
            commands::list_devices,
            commands::get_device_info,
            commands::start_device_tracker,
            // Wireless
            commands::wifi_connect,
            commands::wifi_disconnect,
            commands::wifi_pair,
            commands::generate_wifi_qr,
            commands::list_mdns_services,
            commands::start_wifi_qr_watcher,
            commands::stop_wifi_qr_watcher,
            // Connection Troubleshooter
            commands::restart_adb_server,
            commands::diagnose_connection,
            commands::reset_usb_tcpip,
            // Display / Keys / Media
            commands::get_display_info,
            commands::set_resolution,
            commands::set_density,
            commands::get_screen_sim_state,
            commands::apply_screen_config,
            commands::set_cutout_overlay,
            commands::reset_screen_config,
            commands::send_keyevent,
            commands::take_screenshot,
            commands::capture_screen_preview,
            commands::record_screen_clip,
            commands::run_shell_command,
            // Scrcpy
            commands::build_scrcpy_args,
            commands::launch_scrcpy,
            commands::stop_scrcpy,
            commands::list_scrcpy_sessions,
            // Apps
            commands::list_apps,
            commands::install_apk,
            commands::uninstall_app,
            commands::clear_app_data,
            commands::force_stop_app,
            // Network & GPS
            commands::get_network_state,
            commands::set_wifi_enabled,
            commands::set_data_enabled,
            commands::set_airplane_mode,
            commands::set_http_proxy,
            commands::set_mock_gps,
            commands::get_network_throttle,
            commands::set_network_throttle,
            commands::reset_network_throttle,
            commands::start_network_drop_sim,
            commands::stop_network_drop_sim,
            // Macro Engine
            commands::start_macro_recording,
            commands::stop_macro_recording,
            commands::play_macro,
            commands::stop_macro_playback,
            commands::parse_getevent_sample,
            commands::save_macro_json,
            commands::load_macro_json,
            // Timezone
            commands::get_timezone,
            commands::set_timezone,
            // Emulator / AVD
            commands::list_avds,
            commands::launch_avd,
            commands::clone_avd,
            commands::wipe_avd,
            commands::delete_avd,
            // RN / Metro Debug
            commands::start_rn_log_capture,
            commands::stop_rn_log_capture,
            commands::clear_device_logs,
            commands::setup_metro_reverse,
            commands::probe_metro_status,
            commands::launch_app_package,
            // Monitor & Logcat / Shell
            commands::get_device_metrics,
            commands::get_app_pids,
            commands::start_logcat_stream,
            commands::stop_logcat_stream,
            commands::get_crash_logs,
            commands::open_external_shell,
            // Built-in Network Capture Proxy
            commands::get_proxy_status,
            commands::start_proxy_server,
            commands::stop_proxy_server,
            commands::get_proxy_entries,
            commands::clear_proxy_entries,
            commands::detect_external_proxy_tools,
            commands::push_ca_cert_to_device,
            commands::start_mitmproxy_capture,
            commands::stop_mitmproxy_capture,
            // Event Log & ADB Command Log
            commands::get_event_logs,
            commands::get_event_log_stats,
            commands::export_event_logs_gzip,
            commands::clear_event_logs,
            commands::record_app_event,
            // Deep Link & Intent Tester
            commands::send_intent,
            commands::get_app_links,
            commands::verify_app_links,
            commands::get_top_activity,
            // UI Layout & Hierarchy Inspector
            commands::capture_ui_snapshot,
            commands::tap_point,
            commands::get_ui_debug_flags,
            commands::set_layout_bounds,
            commands::set_gpu_overdraw,
            // Bundled PaddleOCR / RapidOCR (ONNX)
            commands::get_ocr_status,
            commands::run_ocr_on_snapshot,
            // App Permissions & AppOps
            commands::get_app_permissions,
            commands::set_runtime_permission,
            commands::reset_app_permissions,
            commands::set_app_op,
            commands::reset_app_ops,
            // Device File Explorer & App Sandbox
            commands::list_device_files,
            commands::read_device_file_preview,
            commands::pull_device_file,
            commands::push_device_file,
            commands::delete_device_file,
            // Performance, Jank & Exit-Info Profiler
            commands::get_app_exit_info,
            commands::get_gfx_info,
            commands::reset_gfx_info,
            commands::capture_perfetto_trace,
            commands::capture_bugreport,
            commands::get_perf_render_flags,
            commands::set_perf_render_flags,
            // Power, Doze & Dev Options Simulator
            commands::get_battery_status,
            commands::set_battery_simulation,
            commands::reset_battery_simulation,
            commands::get_doze_status,
            commands::set_doze_action,
            commands::set_doze_whitelist,
            commands::get_standby_bucket,
            commands::set_standby_bucket,
            commands::get_dev_options,
            commands::set_animation_scales,
            commands::set_dark_mode,
            commands::set_font_scale,
            commands::set_dev_toggle,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if matches!(event, tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit) {
            let state = app_handle.state::<AppState>();
            if let Ok(mut guard) = state.mitm_stop_tx.try_lock() {
                if let Some(tx) = guard.take() {
                    let _ = tx.send(true);
                }
            }
            if let Ok(mut port_guard) = state.mitm_port.try_lock() {
                *port_guard = None;
            };
        }
    });
}
