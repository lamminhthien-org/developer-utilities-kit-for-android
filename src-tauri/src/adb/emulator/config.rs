use crate::models::AvdInfo;
use std::collections::HashMap;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};

/// Returns the expected emulator executable filename for the current OS.
fn emulator_exe_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "emulator.exe"
    } else {
        "emulator"
    }
}

/// Checks `PATH` and standard Android SDK install locations for the `emulator` binary.
pub fn find_emulator_binary() -> Option<String> {
    let exe = emulator_exe_name();

    // 1. Check PATH
    if let Some(path_var) = env::var_os("PATH") {
        for dir in env::split_paths(&path_var) {
            let candidate = dir.join(exe);
            if candidate.is_file() {
                return Some(candidate.to_string_lossy().to_string());
            }
        }
    }

    // 2. Check ANDROID_HOME and ANDROID_SDK_ROOT
    for var in ["ANDROID_HOME", "ANDROID_SDK_ROOT"] {
        if let Ok(sdk) = env::var(var) {
            let trimmed = sdk.trim();
            if !trimmed.is_empty() {
                let candidate = PathBuf::from(trimmed).join("emulator").join(exe);
                if candidate.is_file() {
                    return Some(candidate.to_string_lossy().to_string());
                }
            }
        }
    }

    // 3. Check standard platform locations
    if let Some(home) = dirs::home_dir() {
        let candidates = [
            home.join("Library/Android/sdk/emulator").join(exe),
            home.join("Android/Sdk/emulator").join(exe),
        ];
        for candidate in candidates {
            if candidate.is_file() {
                return Some(candidate.to_string_lossy().to_string());
            }
        }
    }

    if let Ok(local_app_data) = env::var("LOCALAPPDATA") {
        let trimmed = local_app_data.trim();
        if !trimmed.is_empty() {
            let candidate = PathBuf::from(trimmed)
                .join("Android")
                .join("Sdk")
                .join("emulator")
                .join("emulator.exe");
            if candidate.is_file() {
                return Some(candidate.to_string_lossy().to_string());
            }
        }
    }

    None
}

/// Returns the AVD home directory (`$ANDROID_AVD_HOME` or `~/.android/avd`).
pub fn avd_home() -> Option<PathBuf> {
    if let Ok(val) = env::var("ANDROID_AVD_HOME") {
        let trimmed = val.trim();
        if !trimmed.is_empty() {
            return Some(PathBuf::from(trimmed));
        }
    }
    dirs::home_dir().map(|h| h.join(".android").join("avd"))
}

/// Validates an AVD name (alphanumeric, `_`, `-`, `.`).
pub fn validate_avd_name(name: &str) -> Result<(), String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("AVD name cannot be empty.".to_string());
    }
    if trimmed == "." || trimmed == ".." {
        return Err("AVD name cannot be '.' or '..'.".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
    {
        return Err(
            "AVD name may only contain letters, numbers, '_', '-', and '.'.".to_string(),
        );
    }
    Ok(())
}

/// Parses a simple `key=value` INI file into a HashMap.
pub fn parse_ini_map(content: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with(';') {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once('=') {
            let key = k.trim();
            let val = v.trim();
            if !key.is_empty() {
                map.insert(key.to_string(), val.to_string());
            }
        }
    }
    map
}

fn parse_ram_mb(raw: &str) -> Option<i32> {
    let trimmed = raw.trim();
    let upper = trimmed.to_ascii_uppercase();
    let digits = upper
        .strip_suffix("MB")
        .or_else(|| upper.strip_suffix('M'))
        .unwrap_or(&upper)
        .trim();
    digits.parse::<i32>().ok()
}

/// Parses `<avd>.avd/config.ini` contents into an `AvdInfo` struct.
pub fn parse_avd_config(name: &str, path: PathBuf, config_content: &str) -> AvdInfo {
    let map = parse_ini_map(config_content);
    let non_empty = |key: &str| {
        map.get(key)
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
    };

    AvdInfo {
        name: name.to_string(),
        display_name: non_empty("avd.ini.displayname"),
        target: non_empty("target"),
        device_name: non_empty("hw.device.name"),
        ram_mb: map.get("hw.ramSize").and_then(|v| parse_ram_mb(v)),
        disk_size_bytes: None,
        path: path.to_string_lossy().to_string(),
    }
}

pub(super) fn dir_size_bytes(path: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(path) else {
        return 0;
    };
    let mut total = 0u64;
    for entry in entries.flatten() {
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        if meta.is_file() {
            total = total.saturating_add(meta.len());
        } else if meta.is_dir() {
            total = total.saturating_add(dir_size_bytes(&entry.path()));
        }
    }
    total
}

pub(super) fn resolve_avd_dir(
    avd_root: &Path,
    ini_map: &HashMap<String, String>,
    name: &str,
) -> PathBuf {
    if let Some(p) = ini_map
        .get("path")
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
    {
        let candidate = PathBuf::from(p);
        if candidate.exists() {
            return candidate;
        }
    }
    if let Some(rel) = ini_map
        .get("path.rel")
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
    {
        if let Some(parent) = avd_root.parent() {
            let candidate = parent.join(rel);
            if candidate.exists() {
                return candidate;
            }
        }
        let candidate = avd_root.join(rel);
        if candidate.exists() {
            return candidate;
        }
    }
    avd_root.join(format!("{name}.avd"))
}

pub(super) fn update_ini_keys(content: &str, updates: &[(&str, String)]) -> String {
    let mut seen = vec![false; updates.len()];
    let mut out_lines: Vec<String> = Vec::new();

    for line in content.lines() {
        let trimmed = line.trim();
        let mut replaced = false;
        if let Some((k, _)) = trimmed.split_once('=') {
            let key = k.trim();
            for (idx, (uk, uv)) in updates.iter().enumerate() {
                if key == *uk {
                    out_lines.push(format!("{uk}={uv}"));
                    seen[idx] = true;
                    replaced = true;
                    break;
                }
            }
        }
        if !replaced {
            out_lines.push(line.to_string());
        }
    }

    for (idx, (uk, uv)) in updates.iter().enumerate() {
        if !seen[idx] {
            out_lines.push(format!("{uk}={uv}"));
        }
    }

    let mut result = out_lines.join("\n");
    result.push('\n');
    result
}
