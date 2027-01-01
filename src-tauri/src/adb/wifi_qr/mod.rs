mod payload;

pub use payload::*;

use crate::models::{AppState, MdnsService, WifiPairingEvent};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::process::Command;
use tokio::sync::watch;

const PAIRING_SERVICE_TYPE: &str = "_adb-tls-pairing._tcp";
const CONNECT_SERVICE_TYPE: &str = "_adb-tls-connect._tcp";

/// Runs `adb mdns services` and returns parsed discovered services.
pub async fn list_mdns_services(adb_bin: &str) -> Result<Vec<MdnsService>, String> {
    let output = Command::new(adb_bin)
        .args(["mdns", "services"])
        .output()
        .await
        .map_err(|e| format!("Failed to execute adb mdns services: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);

    if !output.status.success() {
        let msg = if !stderr.trim().is_empty() {
            stderr.trim().to_string()
        } else {
            stdout.trim().to_string()
        };
        return Err(format!("adb mdns services failed: {msg}"));
    }

    Ok(parse_mdns_services(&stdout))
}

fn emit_pairing_event(
    app: &AppHandle,
    stage: &str,
    message: impl Into<String>,
    address: Option<String>,
) {
    let payload = WifiPairingEvent {
        stage: stage.to_string(),
        message: message.into(),
        address,
    };
    let _ = app.emit("wifi-pairing-event", payload);
}

async fn run_adb_cmd(adb_bin: &str, args: &[&str]) -> Result<(bool, String), String> {
    let started = std::time::Instant::now();
    let command_str = crate::event_log::format_command(adb_bin, args);
    let serial = crate::event_log::extract_serial(args);
    let owned_args: Vec<String> = args.iter().map(|s| (*s).to_string()).collect();

    let output = match Command::new(adb_bin).args(args).output().await {
        Ok(o) => o,
        Err(e) => {
            let err_msg = format!("Failed to run adb {}: {e}", args.join(" "));
            crate::event_log::record(
                "adb",
                "wifi_qr_adb",
                serial,
                command_str,
                owned_args,
                "",
                &err_msg,
                None,
                false,
                started.elapsed().as_millis() as u64,
                None,
            );
            return Err(err_msg);
        }
    };

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    crate::event_log::record(
        "adb",
        "wifi_qr_adb",
        serial,
        command_str,
        owned_args,
        &stdout,
        &stderr,
        output.status.code(),
        output.status.success(),
        started.elapsed().as_millis() as u64,
        None,
    );

    let combined = match (stdout.is_empty(), stderr.is_empty()) {
        (false, true) => stdout,
        (true, false) => stderr,
        (false, false) => format!("{stdout}\n{stderr}"),
        (true, true) => String::new(),
    };

    Ok((output.status.success(), combined))
}

/// Stops any active Wireless QR pairing watcher.
pub async fn stop_qr_watcher(state: &AppState) {
    if let Some(tx) = state.qr_stop_tx.lock().await.take() {
        let _ = tx.send(true);
    }
}

/// Starts a background watcher that polls mDNS for the pairing service matching
/// `service_name`, pairs with `password`, then connects to the corresponding
/// `_adb-tls-connect._tcp` endpoint.
pub async fn start_qr_watcher(
    app: AppHandle,
    state: &AppState,
    adb_bin: String,
    service_name: String,
    password: String,
) -> Result<(), String> {
    stop_qr_watcher(state).await;

    let (stop_tx, mut stop_rx) = watch::channel(false);
    *state.qr_stop_tx.lock().await = Some(stop_tx);

    emit_pairing_event(
        &app,
        "waiting",
        "Waiting for device to scan QR code...",
        None,
    );

    tokio::spawn(async move {
        let poll_interval = Duration::from_millis(1200);

        // Phase 1: Wait for pairing service advertisement matching service_name.
        let pair_addr = loop {
            if *stop_rx.borrow() {
                return;
            }

            if let Ok(services) = list_mdns_services(&adb_bin).await {
                if let Some(found) = services.into_iter().find(|s| {
                    s.service_type.contains(PAIRING_SERVICE_TYPE)
                        && (s.name == service_name || s.name.contains(&service_name))
                }) {
                    break found.address;
                }
            }

            tokio::select! {
                _ = stop_rx.changed() => {
                    if *stop_rx.borrow() {
                        return;
                    }
                }
                _ = tokio::time::sleep(poll_interval) => {}
            }
        };

        emit_pairing_event(
            &app,
            "pairing",
            format!("Pairing with {pair_addr}..."),
            Some(pair_addr.clone()),
        );

        // Phase 2: Execute `adb pair <pair_addr> <password>`.
        match run_adb_cmd(&adb_bin, &["pair", &pair_addr, &password]).await {
            Ok((ok, out)) => {
                let lower = out.to_ascii_lowercase();
                if !ok || lower.contains("failed") || lower.contains("error") {
                    let mut msg = if out.is_empty() {
                        format!("Pairing failed for {pair_addr}")
                    } else {
                        out
                    };
                    let mut synthetic = crate::models::CommandResult {
                        success: false,
                        message: msg.clone(),
                        stdout: msg.clone(),
                        stderr: String::new(),
                    };
                    crate::adb::troubleshoot::enrich_adb_error(&mut synthetic);
                    msg = synthetic.message;
                    emit_pairing_event(&app, "error", msg, Some(pair_addr));
                    return;
                }
            }
            Err(e) => {
                emit_pairing_event(&app, "error", e, Some(pair_addr));
                return;
            }
        }

        emit_pairing_event(
            &app,
            "connecting",
            "Paired! Discovering wireless connect endpoint...",
            Some(pair_addr.clone()),
        );

        // Phase 3: Find matching `_adb-tls-connect._tcp` and run `adb connect`.
        let pair_host = extract_host(&pair_addr).map(|h| h.to_string());
        let mut connect_addr: Option<String> = None;

        for _ in 0..15 {
            if *stop_rx.borrow() {
                return;
            }

            if let Ok(services) = list_mdns_services(&adb_bin).await {
                if let Some(found) = services.into_iter().find(|s| {
                    if !s.service_type.contains(CONNECT_SERVICE_TYPE) {
                        return false;
                    }
                    if let Some(ref host) = pair_host {
                        if extract_host(&s.address) == Some(host.as_str()) {
                            return true;
                        }
                    }
                    s.name.contains(&service_name)
                }) {
                    connect_addr = Some(found.address);
                    break;
                }
            }

            tokio::select! {
                _ = stop_rx.changed() => {
                    if *stop_rx.borrow() {
                        return;
                    }
                }
                _ = tokio::time::sleep(Duration::from_millis(1000)) => {}
            }
        }

        let Some(conn_addr) = connect_addr else {
            emit_pairing_event(
                &app,
                "error",
                "Paired successfully, but timed out waiting for _adb-tls-connect._tcp service.",
                Some(pair_addr),
            );
            return;
        };

        match run_adb_cmd(&adb_bin, &["connect", &conn_addr]).await {
            Ok((ok, out)) => {
                let lower = out.to_ascii_lowercase();
                if ok
                    && !lower.contains("failed")
                    && !lower.contains("unable to connect")
                    && !lower.contains("cannot connect")
                {
                    emit_pairing_event(
                        &app,
                        "connected",
                        if out.is_empty() {
                            format!("Connected to {conn_addr}")
                        } else {
                            out
                        },
                        Some(conn_addr),
                    );
                } else {
                    emit_pairing_event(
                        &app,
                        "error",
                        if out.is_empty() {
                            format!("Failed to connect to {conn_addr}")
                        } else {
                            out
                        },
                        Some(conn_addr),
                    );
                }
            }
            Err(e) => {
                emit_pairing_event(&app, "error", e, Some(conn_addr));
            }
        }
    });

    Ok(())
}
