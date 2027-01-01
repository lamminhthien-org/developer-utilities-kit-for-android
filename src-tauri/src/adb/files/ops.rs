use crate::adb::client::{run_adb, run_adb_bytes, run_adb_shell};
use crate::models::CommandResult;
use std::path::Path;

use super::parser::parse_ls_la_output;
use super::path::{
    is_not_debuggable_message, normalize_path, shell_quote, validate_delete_path,
    validate_package_name,
};
use super::{FileListResult, FilePreviewResult};

const DEFAULT_PREVIEW_MAX_BYTES: usize = 256 * 1024;
const BINARY_SNIFF_BYTES: usize = 1024;

/// Lists files and directories on device storage or inside a debuggable app sandbox (`run-as`).
pub async fn list_device_files(
    adb_bin: &str,
    serial: &str,
    path: &str,
    package_name: Option<&str>,
) -> Result<FileListResult, String> {
    let is_sandbox = package_name.is_some();
    let norm_path = normalize_path(path, is_sandbox);

    let (pkg_owned, command) = match package_name {
        Some(pkg) => {
            let valid_pkg = validate_package_name(pkg)?;
            (
                Some(valid_pkg.to_string()),
                format!("run-as {valid_pkg} ls -la {}", shell_quote(&norm_path)),
            )
        }
        None => (None, format!("ls -la {}", shell_quote(&norm_path))),
    };

    let res = run_adb_shell(adb_bin, serial, &command).await?;
    let combined = format!("{}\n{}", res.stderr, res.stdout);

    if is_sandbox && is_not_debuggable_message(&combined) {
        let err_msg = format!(
            "Package '{}' is not debuggable. Android's `run-as` only allows inspecting apps built with android:debuggable=\"true\" (debug builds).",
            pkg_owned.as_deref().unwrap_or("app")
        );
        return Ok(FileListResult {
            path: norm_path,
            package_name: pkg_owned,
            entries: Vec::new(),
            error: Some(err_msg),
            not_debuggable: true,
        });
    }

    if !res.success {
        let msg = if !res.stderr.is_empty() {
            res.stderr
        } else if !res.stdout.is_empty() {
            res.stdout
        } else {
            format!("Failed to list '{norm_path}'")
        };
        return Ok(FileListResult {
            path: norm_path,
            package_name: pkg_owned,
            entries: Vec::new(),
            error: Some(msg),
            not_debuggable: false,
        });
    }

    let entries = parse_ls_la_output(&res.stdout, &norm_path, is_sandbox);
    Ok(FileListResult {
        path: norm_path,
        package_name: pkg_owned,
        entries,
        error: None,
        not_debuggable: false,
    })
}

/// Reads a bounded preview of a file via `exec-out cat` (or `exec-out run-as <pkg> cat`).
pub async fn read_device_file_preview(
    adb_bin: &str,
    serial: &str,
    path: &str,
    package_name: Option<&str>,
    max_bytes: Option<usize>,
) -> Result<FilePreviewResult, String> {
    let is_sandbox = package_name.is_some();
    let norm_path = normalize_path(path, is_sandbox);
    let quoted_path = shell_quote(&norm_path);
    let limit = max_bytes.unwrap_or(DEFAULT_PREVIEW_MAX_BYTES).max(1);

    let bytes = match package_name {
        Some(pkg) => {
            let valid_pkg = validate_package_name(pkg)?;
            run_adb_bytes(
                adb_bin,
                &["-s", serial, "exec-out", "run-as", valid_pkg, "cat", &quoted_path],
            )
            .await?
        }
        None => {
            run_adb_bytes(adb_bin, &["-s", serial, "exec-out", "cat", &quoted_path]).await?
        }
    };

    if is_sandbox && bytes.len() < 512 {
        let maybe_err = String::from_utf8_lossy(&bytes);
        if is_not_debuggable_message(&maybe_err) {
            return Err(format!("Cannot read file: {}", maybe_err.trim()));
        }
    }

    let size_bytes = bytes.len();
    let is_binary = bytes.iter().take(BINARY_SNIFF_BYTES).any(|&b| b == 0);
    let truncated = size_bytes > limit;

    if is_binary {
        return Ok(FilePreviewResult {
            path: norm_path,
            content: String::new(),
            truncated,
            is_binary: true,
            size_bytes,
        });
    }

    let slice = &bytes[..size_bytes.min(limit)];
    let content = String::from_utf8_lossy(slice).into_owned();

    Ok(FilePreviewResult {
        path: norm_path,
        content,
        truncated,
        is_binary: false,
        size_bytes,
    })
}

/// Pulls a file from device storage (`adb pull`) or app sandbox (`exec-out run-as <pkg> cat`).
pub async fn pull_device_file(
    adb_bin: &str,
    serial: &str,
    remote_path: &str,
    local_path: &str,
    package_name: Option<&str>,
) -> Result<CommandResult, String> {
    let local_trimmed = local_path.trim();
    if local_trimmed.is_empty() {
        return Err("Local destination path cannot be empty.".to_string());
    }

    match package_name {
        Some(pkg) => {
            let valid_pkg = validate_package_name(pkg)?;
            let norm_remote = normalize_path(remote_path, true);
            let quoted_remote = shell_quote(&norm_remote);

            let bytes = run_adb_bytes(
                adb_bin,
                &[
                    "-s",
                    serial,
                    "exec-out",
                    "run-as",
                    valid_pkg,
                    "cat",
                    &quoted_remote,
                ],
            )
            .await?;

            if bytes.len() < 512 {
                let maybe_err = String::from_utf8_lossy(&bytes);
                if is_not_debuggable_message(&maybe_err) {
                    return Err(maybe_err.trim().to_string());
                }
            }

            if let Some(parent) = Path::new(local_trimmed).parent() {
                if !parent.as_os_str().is_empty() {
                    tokio::fs::create_dir_all(parent)
                        .await
                        .map_err(|e| format!("Failed to create destination folder: {e}"))?;
                }
            }

            tokio::fs::write(local_trimmed, &bytes)
                .await
                .map_err(|e| format!("Failed to write file '{local_trimmed}': {e}"))?;

            let msg = format!("Pulled {} bytes to {local_trimmed}", bytes.len());
            Ok(CommandResult {
                success: true,
                message: msg.clone(),
                stdout: msg,
                stderr: String::new(),
            })
        }
        None => {
            let norm_remote = normalize_path(remote_path, false);
            run_adb(adb_bin, &["-s", serial, "pull", &norm_remote, local_trimmed]).await
        }
    }
}

/// Pushes a local file to device storage via `adb push`.
pub async fn push_device_file(
    adb_bin: &str,
    serial: &str,
    local_path: &str,
    remote_path: &str,
) -> Result<CommandResult, String> {
    let local_trimmed = local_path.trim();
    if local_trimmed.is_empty() {
        return Err("Local source path cannot be empty.".to_string());
    }
    let norm_remote = normalize_path(remote_path, false);
    run_adb(adb_bin, &["-s", serial, "push", local_trimmed, &norm_remote]).await
}

/// Deletes a file or directory on device storage or inside an app sandbox (`rm -rf`).
pub async fn delete_device_file(
    adb_bin: &str,
    serial: &str,
    remote_path: &str,
    package_name: Option<&str>,
) -> Result<CommandResult, String> {
    let is_sandbox = package_name.is_some();
    let safe_path = validate_delete_path(remote_path, is_sandbox)?;
    let quoted_path = shell_quote(&safe_path);

    let command = match package_name {
        Some(pkg) => {
            let valid_pkg = validate_package_name(pkg)?;
            format!("run-as {valid_pkg} rm -rf {quoted_path}")
        }
        None => format!("rm -rf {quoted_path}"),
    };

    run_adb_shell(adb_bin, serial, &command).await
}
