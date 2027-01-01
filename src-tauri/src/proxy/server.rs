use std::collections::VecDeque;
use std::net::UdpSocket;
use std::sync::Arc;
use std::time::Duration;

use chrono::Utc;
use tauri::AppHandle;
use tokio::net::TcpListener;
use tokio::sync::{watch, Mutex};

use crate::models::{ProxyCaptureEntry, ProxyStatus};

use super::handlers::handle_client;

pub struct ProxyRuntime {
    pub port: u16,
    pub bind_addr: String,
    pub lan_ip: String,
    pub started_at: String,
    pub stop_tx: watch::Sender<bool>,
}

pub fn detect_lan_ip() -> String {
    let socket = UdpSocket::bind("0.0.0.0:0");
    if let Ok(sock) = socket {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = sock.local_addr() {
                let ip = addr.ip();
                if !ip.is_loopback() && !ip.is_unspecified() {
                    return ip.to_string();
                }
            }
        }
    }
    "127.0.0.1".to_string()
}

pub async fn start_proxy_server(
    app: AppHandle,
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
    port: u16,
) -> Result<ProxyStatus, String> {
    start_proxy_server_inner(Some(app), runtime_slot, entries, port).await
}

pub async fn start_proxy_server_headless(
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
    port: u16,
) -> Result<ProxyStatus, String> {
    start_proxy_server_inner(None, runtime_slot, entries, port).await
}

async fn start_proxy_server_inner(
    app: Option<AppHandle>,
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
    port: u16,
) -> Result<ProxyStatus, String> {
    // Stop existing server if running
    stop_proxy_server(runtime_slot.clone()).await?;

    let bind_addr = format!("0.0.0.0:{port}");
    let listener = TcpListener::bind(&bind_addr)
        .await
        .map_err(|e| format!("Failed to bind proxy on {bind_addr}: {e}"))?;

    let lan_ip = detect_lan_ip();
    let started_at = Utc::now().to_rfc3339();
    let (stop_tx, mut stop_rx) = watch::channel(false);

    {
        let mut guard = runtime_slot.lock().await;
        *guard = Some(ProxyRuntime {
            port,
            bind_addr: bind_addr.clone(),
            lan_ip: lan_ip.clone(),
            started_at: started_at.clone(),
            stop_tx,
        });
    }

    let entries_for_task = entries.clone();
    let app_for_task = app.clone();
    tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = stop_rx.changed() => {
                    if *stop_rx.borrow() {
                        break;
                    }
                }
                accept_res = listener.accept() => {
                    match accept_res {
                        Ok((stream, _peer)) => {
                            let app_clone = app_for_task.clone();
                            let entries_clone = entries_for_task.clone();
                            tokio::spawn(async move {
                                handle_client(stream, app_clone, entries_clone).await;
                            });
                        }
                        Err(_) => {
                            tokio::time::sleep(Duration::from_millis(50)).await;
                        }
                    }
                }
            }
        }
    });

    let captured_count = entries.lock().await.len();
    Ok(ProxyStatus {
        running: true,
        port,
        bind_addr,
        lan_ip,
        started_at: Some(started_at),
        captured_count,
    })
}

pub async fn stop_proxy_server(
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
) -> Result<(), String> {
    let mut guard = runtime_slot.lock().await;
    if let Some(rt) = guard.take() {
        let _ = rt.stop_tx.send(true);
    }
    Ok(())
}

pub async fn get_proxy_status(
    runtime_slot: Arc<Mutex<Option<ProxyRuntime>>>,
    entries: Arc<Mutex<VecDeque<ProxyCaptureEntry>>>,
) -> ProxyStatus {
    let guard = runtime_slot.lock().await;
    let captured_count = entries.lock().await.len();
    if let Some(rt) = guard.as_ref() {
        ProxyStatus {
            running: true,
            port: rt.port,
            bind_addr: rt.bind_addr.clone(),
            lan_ip: rt.lan_ip.clone(),
            started_at: Some(rt.started_at.clone()),
            captured_count,
        }
    } else {
        ProxyStatus {
            running: false,
            port: 8888,
            bind_addr: "0.0.0.0:8888".to_string(),
            lan_ip: detect_lan_ip(),
            started_at: None,
            captured_count,
        }
    }
}
