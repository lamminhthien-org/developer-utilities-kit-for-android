use crate::adb::client::{run_adb, run_adb_bytes, run_adb_shell};
use crate::models::CommandResult;
use serde::{Deserialize, Serialize};
use std::path::Path;

const DEFAULT_PREVIEW_MAX_BYTES: usize = 256 * 1024;
const BINARY_SNIFF_BYTES: usize = 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceFileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub is_symlink: bool,
    pub size_bytes: Option<u64>,
    pub permissions: String,
    pub modified: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileListResult {
    pub path: String,
    pub package_name: Option<String>,
    pub entries: Vec<DeviceFileEntry>,
    pub error: Option<String>,
    pub not_debuggable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilePreviewResult {
    pub path: String,
    pub content: String,
    pub truncated: bool,
    pub is_binary: bool,
    pub size_bytes: usize,
}

/// Validates an Android package name to prevent shell injection.
pub fn validate_package_name(package_name: &str) -> Result<&str, String> {
    let trimmed = package_name.trim();
    if trimmed.is_empty() {
        return Err("Package name cannot be empty.".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_')
    {
        return Err(format!("Invalid package name: '{trimmed}'"));
    }
    Ok(trimmed)
}

/// Safely single-quotes a string for POSIX shells on Android.
pub fn shell_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

/// Normalizes a device or app-sandbox path.
pub fn normalize_path(path: &str, is_sandbox: bool) -> String {
    let trimmed = path.trim();
    if is_sandbox {
        if trimmed.is_empty() || trimmed == "." || trimmed == "./" {
            return ".".to_string();
        }
        let is_abs = trimmed.starts_with('/');
        let mut parts: Vec<&str> = Vec::new();
        for seg in trimmed.split('/') {
            if seg.is_empty() || seg == "." {
                continue;
            }
            parts.push(seg);
        }
        if parts.is_empty() {
            return if is_abs {
                "/".to_string()
            } else {
                ".".to_string()
            };
        }
        if is_abs {
            format!("/{}", parts.join("/"))
        } else {
            parts.join("/")
        }
    } else {
        if trimmed.is_empty() || trimmed == "/" {
            return "/".to_string();
        }
        let parts: Vec<&str> = trimmed
            .split('/')
            .filter(|seg| !seg.is_empty() && *seg != ".")
            .collect();
        if parts.is_empty() {
            "/".to_string()
        } else {
            format!("/{}", parts.join("/"))
        }
    }
}

/// Joins a base directory path and a child entry name.
pub fn join_path(base: &str, name: &str, is_sandbox: bool) -> String {
    let clean_name = name.trim_matches('/');
    if is_sandbox {
        let norm_base = normalize_path(base, true);
        if norm_base == "." {
            clean_name.to_string()
        } else if norm_base == "/" {
            format!("/{clean_name}")
        } else {
            format!("{norm_base}/{clean_name}")
        }
    } else {
        let norm_base = normalize_path(base, false);
        if norm_base == "/" {
            format!("/{clean_name}")
        } else {
            format!("{norm_base}/{clean_name}")
        }
    }
}

/// Validates a target path before executing `rm -rf`.
pub fn validate_delete_path(path: &str, is_sandbox: bool) -> Result<String, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Refusing to delete an empty path.".to_string());
    }
    let normalized = normalize_path(trimmed, is_sandbox);
    if normalized == "/" || normalized == "." || normalized == ".." {
        return Err(format!("Refusing to delete protected root path '{normalized}'."));
    }
    if normalized
        .split('/')
        .all(|seg| seg.is_empty() || seg == "." || seg == "..")
    {
        return Err(format!("Refusing to delete unsafe path '{normalized}'."));
    }
    Ok(normalized)
}

fn is_not_debuggable_message(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    lower.contains("not debuggable") || lower.contains("package is not debuggable")
}

fn is_iso_date(token: &str) -> bool {
    let bytes = token.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit())
}

fn is_time_token(token: &str) -> bool {
    let bytes = token.as_bytes();
    (bytes.len() == 5
        && bytes[2] == b':'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 2 || b.is_ascii_digit()))
        || (bytes.len() == 8
            && bytes[2] == b':'
            && bytes[5] == b':'
            && bytes
                .iter()
                .enumerate()
                .all(|(i, b)| i == 2 || i == 5 || b.is_ascii_digit()))
}

fn is_month_abbr(token: &str) -> bool {
    matches!(
        token,
        "Jan"
            | "Feb"
            | "Mar"
            | "Apr"
            | "May"
            | "Jun"
            | "Jul"
            | "Aug"
            | "Sep"
            | "Oct"
            | "Nov"
            | "Dec"
    )
}

fn is_permission_token(token: &str) -> bool {
    let bytes = token.as_bytes();
    if bytes.len() < 10 {
        return false;
    }
    matches!(bytes[0], b'-' | b'd' | b'l' | b'c' | b'b' | b'p' | b's')
        && bytes[1..10].iter().all(|b| {
            matches!(
                b,
                b'r' | b'w' | b'x' | b'-' | b's' | b'S' | b't' | b'T'
            )
        })
}

/// Returns the byte offset immediately after the `n`-th whitespace-separated token.
fn slice_after_token(line: &str, token_index: usize) -> Option<&str> {
    let mut in_token = false;
    let mut current_idx: Option<usize> = None;

    for (i, ch) in line.char_indices() {
        if ch.is_whitespace() {
            if in_token {
                in_token = false;
                if current_idx == Some(token_index) {
                    return Some(line[i..].trim_start());
                }
            }
        } else if !in_token {
            in_token = true;
            current_idx = Some(match current_idx {
                None => 0,
                Some(idx) => idx + 1,
            });
        }
    }
    None
}

/// Parses Android `ls -la` output into sorted `DeviceFileEntry` records.
pub fn parse_ls_la_output(
    output: &str,
    base_path: &str,
    is_sandbox: bool,
) -> Vec<DeviceFileEntry> {
    let mut entries = Vec::new();

    for raw_line in output.lines() {
        let line = raw_line.trim_end();
        if line.is_empty() || line.starts_with("total ") {
            continue;
        }

        let tokens: Vec<&str> = line.split_whitespace().collect();
        if tokens.len() < 6 {
            continue;
        }

        let perms = tokens[0];
        if !is_permission_token(perms) {
            continue;
        }

        let is_dir = perms.starts_with('d');
        let is_symlink = perms.starts_with('l');

        // Toybox / Android format: perms links owner group size YYYY-MM-DD HH:MM name
        let (size_bytes, modified, raw_name) =
            if let Some(date_idx) = tokens.iter().position(|t| is_iso_date(t)) {
                if date_idx + 1 >= tokens.len() {
                    continue;
                }
                let time_idx = if is_time_token(tokens[date_idx + 1]) {
                    date_idx + 1
                } else {
                    date_idx
                };
                let size = if date_idx > 0 && !is_dir {
                    tokens[date_idx - 1].parse::<u64>().ok()
                } else {
                    None
                };
                let mod_str = if time_idx > date_idx {
                    format!("{} {}", tokens[date_idx], tokens[time_idx])
                } else {
                    tokens[date_idx].to_string()
                };
                let Some(name_part) = slice_after_token(line, time_idx) else {
                    continue;
                };
                (size, mod_str, name_part)
            } else if tokens.len() >= 9 && is_month_abbr(tokens[5]) {
                // Classic POSIX / busybox format: perms links owner group size Mon DD HH:MM/YYYY name
                let size = if !is_dir {
                    tokens[4].parse::<u64>().ok()
                } else {
                    None
                };
                let mod_str = format!("{} {} {}", tokens[5], tokens[6], tokens[7]);
                let Some(name_part) = slice_after_token(line, 7) else {
                    continue;
                };
                (size, mod_str, name_part)
            } else {
                continue;
            };

        let name = if is_symlink {
            raw_name
                .split_once(" -> ")
                .map(|(n, _)| n)
                .unwrap_or(raw_name)
                .trim()
        } else {
            raw_name.trim()
        };

        if name.is_empty() || name == "." || name == ".." {
            continue;
        }

        let full_path = join_path(base_path, name, is_sandbox);
        entries.push(DeviceFileEntry {
            name: name.to_string(),
            path: full_path,
            is_dir,
            is_symlink,
            size_bytes,
            permissions: perms.to_string(),
            modified,
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.name.cmp(&b.name))
    });

    entries
}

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
            return Err(format!(
                "Cannot read file: {}",
                maybe_err.trim()
            ));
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_package_name() {
        assert_eq!(validate_package_name("com.example.app").unwrap(), "com.example.app");
        assert_eq!(
            validate_package_name(" com.my_app.v2 ").unwrap(),
            "com.my_app.v2"
        );
        assert!(validate_package_name("").is_err());
        assert!(validate_package_name("   ").is_err());
        assert!(validate_package_name("com.example.app; rm -rf /").is_err());
        assert!(validate_package_name("com.example/bad").is_err());
    }

    #[test]
    fn test_shell_quote() {
        assert_eq!(shell_quote("/sdcard/Download"), "'/sdcard/Download'");
        assert_eq!(
            shell_quote("/sdcard/my file's.txt"),
            "'/sdcard/my file'\\''s.txt'"
        );
    }

    #[test]
    fn test_normalize_path_device_storage() {
        assert_eq!(normalize_path("", false), "/");
        assert_eq!(normalize_path("/", false), "/");
        assert_eq!(normalize_path("///sdcard//Download/", false), "/sdcard/Download");
        assert_eq!(normalize_path("sdcard/DCIM", false), "/sdcard/DCIM");
    }

    #[test]
    fn test_normalize_path_sandbox() {
        assert_eq!(normalize_path("", true), ".");
        assert_eq!(normalize_path(".", true), ".");
        assert_eq!(normalize_path("./", true), ".");
        assert_eq!(normalize_path("./shared_prefs/", true), "shared_prefs");
        assert_eq!(normalize_path("databases//app.db", true), "databases/app.db");
        assert_eq!(normalize_path("/data/data/com.foo/files/", true), "/data/data/com.foo/files");
    }

    #[test]
    fn test_validate_delete_path() {
        assert!(validate_delete_path("", false).is_err());
        assert!(validate_delete_path("/", false).is_err());
        assert!(validate_delete_path("///", false).is_err());
        assert!(validate_delete_path(".", true).is_err());
        assert!(validate_delete_path("./", true).is_err());
        assert!(validate_delete_path("..", true).is_err());
        assert_eq!(
            validate_delete_path("/sdcard/Download/test.txt", false).unwrap(),
            "/sdcard/Download/test.txt"
        );
        assert_eq!(
            validate_delete_path("shared_prefs/old.xml", true).unwrap(),
            "shared_prefs/old.xml"
        );
    }

    #[test]
    fn test_parse_ls_la_toybox_sorting_and_symlinks() {
        let output = "\
total 32
drwxrwx--x 2 u0_a123 u0_a123 4096 2026-01-15 10:23 .
drwxrwx--x 5 u0_a123 u0_a123 4096 2026-01-15 10:20 ..
-rw-rw---- 1 u0_a123 u0_a123 1234 2026-01-15 10:23 z_file.xml
drwxrwx--x 2 u0_a123 u0_a123 4096 2026-01-15 10:21 databases
-rw-rw---- 1 u0_a123 u0_a123  512 2026-01-15 10:22 alpha notes.txt
lrwxrwxrwx 1 root    root      11 2026-01-15 10:20 link_dir -> /storage/self/primary
";
        let entries = parse_ls_la_output(output, ".", true);
        assert_eq!(entries.len(), 4);

        // Directories first
        assert_eq!(entries[0].name, "databases");
        assert!(entries[0].is_dir);
        assert!(!entries[0].is_symlink);
        assert_eq!(entries[0].path, "databases");
        assert_eq!(entries[0].size_bytes, None);

        // Files & symlinks alphabetically
        assert_eq!(entries[1].name, "alpha notes.txt");
        assert!(!entries[1].is_dir);
        assert_eq!(entries[1].size_bytes, Some(512));
        assert_eq!(entries[1].modified, "2026-01-15 10:22");
        assert_eq!(entries[1].path, "alpha notes.txt");

        assert_eq!(entries[2].name, "link_dir");
        assert!(entries[2].is_symlink);
        assert_eq!(entries[2].path, "link_dir");

        assert_eq!(entries[3].name, "z_file.xml");
        assert_eq!(entries[3].size_bytes, Some(1234));
    }

    #[test]
    fn test_parse_ls_la_classic_month_format() {
        let output = "\
total 8
-rw-r--r-- 1 shell shell 2048 Jan 15 10:23 report.json
drwxr-xr-x 2 shell shell 4096 Feb  3 2025 logs
";
        let entries = parse_ls_la_output(output, "/sdcard/Download", false);
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].name, "logs");
        assert!(entries[0].is_dir);
        assert_eq!(entries[0].path, "/sdcard/Download/logs");
        assert_eq!(entries[0].modified, "Feb 3 2025");

        assert_eq!(entries[1].name, "report.json");
        assert_eq!(entries[1].size_bytes, Some(2048));
        assert_eq!(entries[1].path, "/sdcard/Download/report.json");
        assert_eq!(entries[1].modified, "Jan 15 10:23");
    }

    #[test]
    fn test_is_not_debuggable_message() {
        assert!(is_not_debuggable_message("run-as: package not debuggable: com.example.prod"));
        assert!(is_not_debuggable_message("Package is not debuggable"));
        assert!(!is_not_debuggable_message("ls: shared_prefs: No such file or directory"));
    }
}
