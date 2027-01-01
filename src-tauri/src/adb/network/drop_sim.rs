use std::time::Duration;

use tauri::{AppHandle, Emitter};
use tokio::sync::watch;

use crate::models::{AppState, CommandResult, NetworkDropConfig, NetworkDropEvent};

use super::controls::{set_airplane_mode, set_data_enabled, set_wifi_enabled};

async fn apply_drop_state(
    adb_bin: &str,
    serial: &str,
    mode: &str,
    disconnected: bool,
) -> Result<CommandResult, String> {
    match mode {
        "wifi" => set_wifi_enabled(adb_bin, serial, !disconnected).await,
        "data" => set_data_enabled(adb_bin, serial, !disconnected).await,
        _ => set_airplane_mode(adb_bin, serial, disconnected).await,
    }
}

async fn sleep_interruptible(total_ms: u64, stop_rx: &mut watch::Receiver<bool>) -> bool {
    let mut remaining = total_ms;
    while remaining > 0 {
        if *stop_rx.borrow() {
            return true;
        }
        let step = remaining.min(100);
        tokio::select! {
            _ = tokio::time::sleep(Duration::from_millis(step)) => {
                remaining = remaining.saturating_sub(step);
            }
            _ = stop_rx.changed() => {
                if *stop_rx.borrow() {
                    return true;
                }
            }
        }
    }
    *stop_rx.borrow()
}

pub async fn stop_network_drop_sim(state: &AppState) {
    let mut guard = state.net_drop_stop_tx.lock().await;
    if let Some(tx) = guard.take() {
        let _ = tx.send(true);
    }
}

pub async fn start_network_drop_sim(
    app: AppHandle,
    state: &AppState,
    adb_bin: String,
    config: NetworkDropConfig,
) -> Result<(), String> {
    let mode = match config.mode.trim().to_ascii_lowercase().as_str() {
        "wifi" => "wifi".to_string(),
        "data" => "data".to_string(),
        "airplane" | "" => "airplane".to_string(),
        other => return Err(format!("Unsupported disconnect mode: {other}")),
    };
    let drop_ms = config.drop_duration_ms.clamp(200, 120_000);
    let cycles = config.cycles.clamp(1, 20);
    let gap_ms = config.reconnect_gap_ms.clamp(500, 60_000);
    let serial = config.serial;

    stop_network_drop_sim(state).await;

    let (stop_tx, mut stop_rx) = watch::channel(false);
    {
        let mut guard = state.net_drop_stop_tx.lock().await;
        *guard = Some(stop_tx);
    }
    let slot = state.net_drop_stop_tx.clone();

    tokio::spawn(async move {
        let mut cancelled = false;
        let mut had_error = false;
        let mode_label = match mode.as_str() {
            "wifi" => "Wi-Fi",
            "data" => "Mobile Data",
            _ => "Airplane Mode",
        };

        for cycle in 1..=cycles {
            if *stop_rx.borrow() {
                cancelled = true;
                break;
            }

            // 1. Disconnect
            if let Err(err) = apply_drop_state(&adb_bin, &serial, &mode, true).await {
                had_error = true;
                let _ = app.emit(
                    "network-drop-event",
                    NetworkDropEvent {
                        stage: "error".to_string(),
                        mode: mode.clone(),
                        current_cycle: cycle,
                        total_cycles: cycles,
                        remaining_ms: 0,
                        message: format!("Failed to disconnect via {mode_label}: {err}"),
                    },
                );
                break;
            }

            // 2. Hold disconnected with 200ms countdown ticks
            let mut remaining = drop_ms;
            while remaining > 0 {
                let _ = app.emit(
                    "network-drop-event",
                    NetworkDropEvent {
                        stage: "dropping".to_string(),
                        mode: mode.clone(),
                        current_cycle: cycle,
                        total_cycles: cycles,
                        remaining_ms: remaining,
                        message: format!(
                            "Cycle {cycle}/{cycles}: {mode_label} disconnected ({:.1}s left)",
                            remaining as f64 / 1000.0
                        ),
                    },
                );
                let step = remaining.min(200);
                if sleep_interruptible(step, &mut stop_rx).await {
                    cancelled = true;
                    break;
                }
                remaining = remaining.saturating_sub(step);
            }

            // 3. Always reconnect after drop (even if cancelled mid-drop)
            let _ = app.emit(
                "network-drop-event",
                NetworkDropEvent {
                    stage: "reconnecting".to_string(),
                    mode: mode.clone(),
                    current_cycle: cycle,
                    total_cycles: cycles,
                    remaining_ms: 0,
                    message: format!("Cycle {cycle}/{cycles}: Restoring {mode_label}..."),
                },
            );
            let _ = apply_drop_state(&adb_bin, &serial, &mode, false).await;

            if cancelled {
                break;
            }

            // 4. Optional gap between cycles
            if cycle < cycles {
                let mut wait_rem = gap_ms;
                while wait_rem > 0 {
                    let _ = app.emit(
                        "network-drop-event",
                        NetworkDropEvent {
                            stage: "waiting".to_string(),
                            mode: mode.clone(),
                            current_cycle: cycle,
                            total_cycles: cycles,
                            remaining_ms: wait_rem,
                            message: format!(
                                "Cycle {cycle}/{cycles} reconnected — next drop in {:.1}s",
                                wait_rem as f64 / 1000.0
                            ),
                        },
                    );
                    let step = wait_rem.min(250);
                    if sleep_interruptible(step, &mut stop_rx).await {
                        cancelled = true;
                        break;
                    }
                    wait_rem = wait_rem.saturating_sub(step);
                }
                if cancelled {
                    break;
                }
            }
        }

        // Clear stop handle
        {
            let mut guard = slot.lock().await;
            guard.take();
        }

        if cancelled {
            let _ = app.emit(
                "network-drop-event",
                NetworkDropEvent {
                    stage: "cancelled".to_string(),
                    mode,
                    current_cycle: 0,
                    total_cycles: cycles,
                    remaining_ms: 0,
                    message: format!("Simulation cancelled — {mode_label} restored."),
                },
            );
        } else if !had_error {
            let _ = app.emit(
                "network-drop-event",
                NetworkDropEvent {
                    stage: "completed".to_string(),
                    mode,
                    current_cycle: cycles,
                    total_cycles: cycles,
                    remaining_ms: 0,
                    message: format!(
                        "Completed {cycles} disconnect/reconnect cycle{} ({:.1}s drop each).",
                        if cycles == 1 { "" } else { "s" },
                        drop_ms as f64 / 1000.0
                    ),
                },
            );
        }
    });

    Ok(())
}
