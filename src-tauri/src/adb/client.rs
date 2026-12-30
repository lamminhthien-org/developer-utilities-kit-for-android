use crate::env_check;
use crate::models::{AppState, CommandResult};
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
    let mut cmd = Command::new(adb_bin);
    cmd.args(args);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd
        .output()
        .await
        .map_err(|e| format!("Failed to execute adb ({adb_bin}): {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let success = output.status.success();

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
    let mut cmd = Command::new(adb_bin);
    cmd.args(args);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd
        .output()
        .await
        .map_err(|e| format!("Failed to execute adb ({adb_bin}): {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            format!("adb exited with status {}", output.status)
        } else {
            stderr
        });
    }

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
