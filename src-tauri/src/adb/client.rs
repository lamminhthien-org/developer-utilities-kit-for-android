use crate::env_check;
use crate::event_log;
use crate::models::{AppState, CommandResult};
use std::time::Instant;
use tokio::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Retrieves the cached `adb` binary path or resolves it via `env_check`.
pub async fn get_adb_path(state: &AppState) -> Result<String, String> {
    {
        let guard = state.adb_path.lock().await;
        if let Some(ref cached) = *guard {
            return Ok(cached.clone());
        }
    }

    let resolved = env_check::resolve_binary("adb")
        .ok_or_else(|| "adb binary not found. Please install Android Platform Tools.".to_string())?;

    *state.adb_path.lock().await = Some(resolved.clone());
    Ok(resolved)
}

/// Runs an adb command and captures stdout/stderr as UTF-8 strings.
pub async fn run_adb(adb_bin: &str, args: &[&str]) -> Result<CommandResult, String> {
    let started = Instant::now();
    let command_str = event_log::format_command(adb_bin, args);
    let serial = event_log::extract_serial(args);
    let owned_args: Vec<String> = args.iter().map(|s| (*s).to_string()).collect();

    let mut cmd = Command::new(adb_bin);
    cmd.args(args);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = match cmd.output().await {
        Ok(o) => o,
        Err(e) => {
            let err_msg = format!("Failed to execute adb ({adb_bin}): {e}");
            event_log::record(
                "adb",
                "run_adb",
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

    let duration_ms = started.elapsed().as_millis() as u64;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let success = output.status.success();
    let exit_code = output.status.code();

    event_log::record(
        "adb",
        "run_adb",
        serial,
        command_str,
        owned_args,
        &stdout,
        &stderr,
        exit_code,
        success,
        duration_ms,
        None,
    );

    let message = if success {
        if !stdout.is_empty() {
            stdout.clone()
        } else {
            "Command completed successfully".to_string()
        }
    } else if !stderr.is_empty() {
        stderr.clone()
    } else if !stdout.is_empty() {
        stdout.clone()
    } else {
        format!("adb exited with status {}", output.status)
    };

    Ok(CommandResult {
        success,
        message,
        stdout,
        stderr,
    })
}

/// Runs an adb command and returns raw stdout bytes (e.g., PNG screenshots).
pub async fn run_adb_bytes(adb_bin: &str, args: &[&str]) -> Result<Vec<u8>, String> {
    let started = Instant::now();
    let command_str = event_log::format_command(adb_bin, args);
    let serial = event_log::extract_serial(args);
    let owned_args: Vec<String> = args.iter().map(|s| (*s).to_string()).collect();

    let mut cmd = Command::new(adb_bin);
    cmd.args(args);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = match cmd.output().await {
        Ok(o) => o,
        Err(e) => {
            let err_msg = format!("Failed to execute adb ({adb_bin}): {e}");
            event_log::record(
                "adb",
                "run_adb_bytes",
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

    let duration_ms = started.elapsed().as_millis() as u64;
    let exit_code = output.status.code();

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let err_msg = if stderr.is_empty() {
            format!("adb exited with status {}", output.status)
        } else {
            stderr
        };
        event_log::record(
            "adb",
            "run_adb_bytes",
            serial,
            command_str,
            owned_args,
            "",
            &err_msg,
            exit_code,
            false,
            duration_ms,
            None,
        );
        return Err(err_msg);
    }

    let meta = format!("{} bytes (binary output omitted)", output.stdout.len());
    event_log::record(
        "adb",
        "run_adb_bytes",
        serial,
        command_str,
        owned_args,
        "",
        "",
        exit_code,
        true,
        duration_ms,
        Some(meta),
    );

    Ok(output.stdout)
}

/// Runs a shell command on a specific device via `adb -s <serial> shell <command>`.
pub async fn run_adb_shell(
    adb_bin: &str,
    serial: &str,
    command: &str,
) -> Result<CommandResult, String> {
    run_adb(adb_bin, &["-s", serial, "shell", command]).await
}
