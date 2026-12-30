use crate::models::{AvdInfo, CommandResult};
use std::collections::HashMap;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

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

fn dir_size_bytes(path: &Path) -> u64 {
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

fn resolve_avd_dir(avd_root: &Path, ini_map: &HashMap<String, String>, name: &str) -> PathBuf {
    if let Some(p) = ini_map.get("path").map(|s| s.trim()).filter(|s| !s.is_empty()) {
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

fn list_avds_sync() -> Result<Vec<AvdInfo>, String> {
    let Some(root) = avd_home() else {
        return Ok(Vec::new());
    };
    if !root.is_dir() {
        return Ok(Vec::new());
    }

    let entries =
        fs::read_dir(&root).map_err(|e| format!("Failed to read AVD directory: {e}"))?;
    let mut avds = Vec::new();

    for entry in entries.flatten() {
        let ini_path = entry.path();
        if !ini_path.is_file() {
            continue;
        }
        let is_ini = ini_path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("ini"))
            .unwrap_or(false);
        if !is_ini {
            continue;
        }
        let Some(name) = ini_path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };

        let ini_content = fs::read_to_string(&ini_path).unwrap_or_default();
        let ini_map = parse_ini_map(&ini_content);
        let avd_dir = resolve_avd_dir(&root, &ini_map, name);
        let config_path = avd_dir.join("config.ini");
        let config_content = fs::read_to_string(&config_path).unwrap_or_default();

        let mut info = parse_avd_config(name, avd_dir.clone(), &config_content);
        if info.target.is_none() {
            info.target = ini_map
                .get("target")
                .map(|v| v.trim().to_string())
                .filter(|v| !v.is_empty());
        }
        if avd_dir.is_dir() {
            let size = dir_size_bytes(&avd_dir);
            info.disk_size_bytes = Some(size);
        }
        avds.push(info);
    }

    avds.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(avds)
}

/// Lists all Android Virtual Devices configured in `avd_home()`.
pub async fn list_avds() -> Result<Vec<AvdInfo>, String> {
    tokio::task::spawn_blocking(list_avds_sync)
        .await
        .map_err(|e| format!("Failed to scan AVDs: {e}"))?
}

fn build_launch_args(name: &str, wipe_data: bool, cold_boot: bool) -> Vec<String> {
    let mut args = vec!["-avd".to_string(), name.to_string()];
    if cold_boot {
        args.push("-no-snapshot-load".to_string());
    }
    if wipe_data {
        args.push("-wipe-data".to_string());
    }
    args
}

/// Launches an AVD detached via `emulator -avd <name> [-no-snapshot-load] [-wipe-data]`.
pub async fn launch_avd(
    name: &str,
    wipe_data: bool,
    cold_boot: bool,
) -> Result<CommandResult, String> {
    validate_avd_name(name)?;
    let bin = find_emulator_binary().ok_or_else(|| {
        "Android emulator binary not found. Set ANDROID_HOME or add emulator to PATH.".to_string()
    })?;

    let args = build_launch_args(name, wipe_data, cold_boot);
    let mut cmd = Command::new(&bin);
    cmd.args(&args);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let arg_refs: Vec<&str> = args.iter().map(|s| s.as_str()).collect();
    let cmd_str = crate::event_log::format_command(&bin, &arg_refs);
    let child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            let err_msg = format!("Failed to launch emulator ({bin}): {e}");
            crate::event_log::record(
                "emulator",
                "launch_avd",
                None,
                cmd_str,
                args,
                "",
                &err_msg,
                None,
                false,
                0,
                Some(format!("avd={name}")),
            );
            return Err(err_msg);
        }
    };
    let pid = child.id();

    let mut flags = Vec::new();
    if cold_boot {
        flags.push("-no-snapshot-load");
    }
    if wipe_data {
        flags.push("-wipe-data");
    }
    let message = if flags.is_empty() {
        format!("Launched AVD '{name}' (PID {pid})")
    } else {
        format!("Launched AVD '{name}' with {} (PID {pid})", flags.join(" "))
    };
    crate::event_log::record(
        "emulator",
        "launch_avd",
        None,
        cmd_str,
        args,
        &message,
        "",
        Some(0),
        true,
        0,
        Some(format!("pid={pid}")),
    );

    Ok(CommandResult {
        success: true,
        message,
        stdout: String::new(),
        stderr: String::new(),
    })
}

fn should_skip_clone_entry(name: &str, is_dir: bool) -> bool {
    if is_dir && name.eq_ignore_ascii_case("snapshots") {
        return true;
    }
    name.ends_with(".lock")
        || name.eq_ignore_ascii_case("multiinstance.lock")
        || name.eq_ignore_ascii_case("cache.img")
}

fn copy_dir_filtered(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst)
        .map_err(|e| format!("Failed to create directory {}: {e}", dst.display()))?;
    let entries =
        fs::read_dir(src).map_err(|e| format!("Failed to read directory {}: {e}", src.display()))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read entry: {e}"))?;
        let file_type = entry
            .file_type()
            .map_err(|e| format!("Failed to read file type: {e}"))?;
        let file_name = entry.file_name().to_string_lossy().to_string();
        if should_skip_clone_entry(&file_name, file_type.is_dir()) {
            continue;
        }
        let src_path = entry.path();
        let dst_path = dst.join(&file_name);
        if file_type.is_dir() {
            copy_dir_filtered(&src_path, &dst_path)?;
        } else if file_type.is_file() {
            fs::copy(&src_path, &dst_path).map_err(|e| {
                format!(
                    "Failed to copy {} to {}: {e}",
                    src_path.display(),
                    dst_path.display()
                )
            })?;
        }
    }
    Ok(())
}

fn update_ini_keys(content: &str, updates: &[(&str, String)]) -> String {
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

fn clone_avd_sync(source_name: &str, new_name: &str) -> Result<AvdInfo, String> {
    validate_avd_name(source_name)?;
    validate_avd_name(new_name)?;
    if source_name == new_name {
        return Err("New AVD name must be different from the source name.".to_string());
    }

    let root = avd_home().ok_or_else(|| "Could not determine AVD home directory.".to_string())?;
    let src_ini = root.join(format!("{source_name}.ini"));
    if !src_ini.is_file() {
        return Err(format!("Source AVD '{source_name}' not found."));
    }
    let src_ini_content =
        fs::read_to_string(&src_ini).map_err(|e| format!("Failed to read source AVD ini: {e}"))?;
    let src_ini_map = parse_ini_map(&src_ini_content);
    let src_dir = resolve_avd_dir(&root, &src_ini_map, source_name);
    if !src_dir.is_dir() {
        return Err(format!(
            "Source AVD directory not found: {}",
            src_dir.display()
        ));
    }

    let dst_ini = root.join(format!("{new_name}.ini"));
    let dst_dir = root.join(format!("{new_name}.avd"));
    if dst_ini.exists() || dst_dir.exists() {
        return Err(format!("AVD '{new_name}' already exists."));
    }

    copy_dir_filtered(&src_dir, &dst_dir)?;

    let dst_config_path = dst_dir.join("config.ini");
    let config_content = fs::read_to_string(&dst_config_path).unwrap_or_default();
    let updated_config = update_ini_keys(
        &config_content,
        &[
            ("avd.ini.displayname", new_name.to_string()),
            ("AvdId", new_name.to_string()),
        ],
    );
    fs::write(&dst_config_path, &updated_config)
        .map_err(|e| format!("Failed to write cloned config.ini: {e}"))?;

    let updated_ini = update_ini_keys(
        &src_ini_content,
        &[
            ("path", dst_dir.to_string_lossy().to_string()),
            ("path.rel", format!("avd/{new_name}.avd")),
        ],
    );
    fs::write(&dst_ini, &updated_ini)
        .map_err(|e| format!("Failed to write cloned AVD ini: {e}"))?;

    let mut info = parse_avd_config(new_name, dst_dir.clone(), &updated_config);
    if info.target.is_none() {
        info.target = src_ini_map
            .get("target")
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());
    }
    info.disk_size_bytes = Some(dir_size_bytes(&dst_dir));
    Ok(info)
}

/// Clones an existing AVD to a new name, skipping transient files and snapshots.
pub async fn clone_avd(source_name: &str, new_name: &str) -> Result<AvdInfo, String> {
    let src = source_name.to_string();
    let dst = new_name.to_string();
    tokio::task::spawn_blocking(move || clone_avd_sync(&src, &dst))
        .await
        .map_err(|e| format!("Failed to clone AVD: {e}"))?
}

fn wipe_avd_sync(name: &str) -> Result<CommandResult, String> {
    validate_avd_name(name)?;
    let root = avd_home().ok_or_else(|| "Could not determine AVD home directory.".to_string())?;
    let ini_path = root.join(format!("{name}.ini"));
    let ini_content = fs::read_to_string(&ini_path).unwrap_or_default();
    let ini_map = parse_ini_map(&ini_content);
    let avd_dir = resolve_avd_dir(&root, &ini_map, name);

    if !avd_dir.is_dir() {
        return Err(format!("AVD directory not found for '{name}'."));
    }

    let targets = [
        "userdata-qemu.img",
        "userdata-qemu.img.qcow2",
        "cache.img",
        "cache.img.qcow2",
    ];
    let mut removed: Vec<String> = Vec::new();

    for file_name in targets {
        let p = avd_dir.join(file_name);
        if p.is_file() {
            fs::remove_file(&p)
                .map_err(|e| format!("Failed to remove {}: {e}", p.display()))?;
            removed.push(file_name.to_string());
        }
    }

    let snapshots = avd_dir.join("snapshots");
    if snapshots.is_dir() {
        fs::remove_dir_all(&snapshots)
            .map_err(|e| format!("Failed to remove snapshots directory: {e}"))?;
        removed.push("snapshots/".to_string());
    }

    if let Ok(entries) = fs::read_dir(&avd_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            let fname = entry.file_name().to_string_lossy().to_string();
            if p.is_file() && fname.ends_with(".lock") {
                fs::remove_file(&p)
                    .map_err(|e| format!("Failed to remove lock file {}: {e}", p.display()))?;
                removed.push(fname);
            }
        }
    }

    let message = if removed.is_empty() {
        format!("AVD '{name}' is already clean (no user data or lock files found).")
    } else {
        format!("Wiped AVD '{name}': removed {}", removed.join(", "))
    };

    Ok(CommandResult {
        success: true,
        message,
        stdout: removed.join("\n"),
        stderr: String::new(),
    })
}

/// Safely wipes userdata, cache, snapshots, and lock files inside an AVD directory.
pub async fn wipe_avd(name: &str) -> Result<CommandResult, String> {
    let name = name.to_string();
    tokio::task::spawn_blocking(move || wipe_avd_sync(&name))
        .await
        .map_err(|e| format!("Failed to wipe AVD: {e}"))?
}

fn delete_avd_sync(name: &str) -> Result<CommandResult, String> {
    validate_avd_name(name)?;
    let root = avd_home().ok_or_else(|| "Could not determine AVD home directory.".to_string())?;
    let ini_path = root.join(format!("{name}.ini"));
    let ini_content = fs::read_to_string(&ini_path).unwrap_or_default();
    let ini_map = parse_ini_map(&ini_content);
    let avd_dir = resolve_avd_dir(&root, &ini_map, name);

    let mut deleted_any = false;
    if ini_path.is_file() {
        fs::remove_file(&ini_path)
            .map_err(|e| format!("Failed to remove {}: {e}", ini_path.display()))?;
        deleted_any = true;
    }
    if avd_dir.is_dir() {
        fs::remove_dir_all(&avd_dir)
            .map_err(|e| format!("Failed to remove {}: {e}", avd_dir.display()))?;
        deleted_any = true;
    }

    if !deleted_any {
        return Err(format!("AVD '{name}' not found."));
    }

    Ok(CommandResult {
        success: true,
        message: format!("Deleted AVD '{name}'"),
        stdout: String::new(),
        stderr: String::new(),
    })
}

/// Permanently deletes an AVD's `.ini` and `.avd/` directory.
pub async fn delete_avd(name: &str) -> Result<CommandResult, String> {
    let name = name.to_string();
    tokio::task::spawn_blocking(move || delete_avd_sync(&name))
        .await
        .map_err(|e| format!("Failed to delete AVD: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_avd_name() {
        assert!(validate_avd_name("Pixel_8_API_35").is_ok());
        assert!(validate_avd_name("test-device.v2").is_ok());
        assert!(validate_avd_name("").is_err());
        assert!(validate_avd_name("   ").is_err());
        assert!(validate_avd_name(".").is_err());
        assert!(validate_avd_name("..").is_err());
        assert!(validate_avd_name("bad name").is_err());
        assert!(validate_avd_name("../escape").is_err());
        assert!(validate_avd_name("a/b").is_err());
    }

    #[test]
    fn test_parse_avd_config() {
        let content = "\
AvdId=Pixel_8_API_35
avd.ini.displayname=Pixel 8 API 35
target=android-35
hw.device.name=pixel_8
hw.ramSize=4096
# comment line
";
        let info = parse_avd_config("Pixel_8_API_35", PathBuf::from("/tmp/Pixel_8.avd"), content);
        assert_eq!(info.name, "Pixel_8_API_35");
        assert_eq!(info.display_name.as_deref(), Some("Pixel 8 API 35"));
        assert_eq!(info.target.as_deref(), Some("android-35"));
        assert_eq!(info.device_name.as_deref(), Some("pixel_8"));
        assert_eq!(info.ram_mb, Some(4096));
        assert_eq!(info.disk_size_bytes, None);
        assert_eq!(info.path, "/tmp/Pixel_8.avd");
    }

    #[test]
    fn test_parse_avd_config_ram_suffix() {
        let content = "hw.ramSize=2048M\n";
        let info = parse_avd_config("Small", PathBuf::from("/tmp/Small.avd"), content);
        assert_eq!(info.ram_mb, Some(2048));
        assert_eq!(info.display_name, None);
    }

    #[test]
    fn test_build_launch_args() {
        assert_eq!(
            build_launch_args("Medium_Phone", false, false),
            vec!["-avd", "Medium_Phone"]
        );
        assert_eq!(
            build_launch_args("Medium_Phone", false, true),
            vec!["-avd", "Medium_Phone", "-no-snapshot-load"]
        );
        assert_eq!(
            build_launch_args("Medium_Phone", true, false),
            vec!["-avd", "Medium_Phone", "-wipe-data"]
        );
        assert_eq!(
            build_launch_args("Medium_Phone", true, true),
            vec!["-avd", "Medium_Phone", "-no-snapshot-load", "-wipe-data"]
        );
    }
}
