use crate::models::{EnvStatus, InstallHint, ToolStatus};
use once_cell::sync::Lazy;
use regex::Regex;
use std::path::{Path, PathBuf};
use tokio::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

static ADB_VERSION_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)Android Debug Bridge version\s+([^\s]+)").unwrap());
static SCRCPY_VERSION_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)scrcpy\s+([^\s]+)").unwrap());

/// Returns the Developer Utilities Kit for Android local bin directory where bundled/user-dropped tools can live.
pub fn app_bin_dir() -> String {
    dirs::data_local_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("developer-utilities-kit-for-android")
        .join("bin")
        .to_string_lossy()
        .to_string()
}

fn binary_filename(tool: &str) -> String {
    if cfg!(target_os = "windows") && !tool.to_lowercase().ends_with(".exe") {
        format!("{tool}.exe")
    } else {
        tool.to_string()
    }
}

fn common_search_dirs() -> Vec<PathBuf> {
    let mut dirs_list = Vec::new();

    // 1. App local bin directory
    dirs_list.push(PathBuf::from(app_bin_dir()));

    // 2. PATH entries
    if let Some(path_var) = std::env::var_os("PATH") {
        dirs_list.extend(std::env::split_paths(&path_var));
    }

    // 3. SDK environment variables
    for env_key in ["ANDROID_HOME", "ANDROID_SDK_ROOT"] {
        if let Some(val) = std::env::var_os(env_key) {
            dirs_list.push(PathBuf::from(val).join("platform-tools"));
        }
    }

    // 4. Common OS-specific locations
    #[cfg(target_os = "macos")]
    {
        dirs_list.push(PathBuf::from("/opt/homebrew/bin"));
        dirs_list.push(PathBuf::from("/usr/local/bin"));
        if let Some(home) = dirs::home_dir() {
            dirs_list.push(home.join("Library/Android/sdk/platform-tools"));
        }
    }

    #[cfg(target_os = "linux")]
    {
        dirs_list.push(PathBuf::from("/usr/bin"));
        dirs_list.push(PathBuf::from("/usr/local/bin"));
        if let Some(home) = dirs::home_dir() {
            dirs_list.push(home.join("Android/Sdk/platform-tools"));
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") {
            let base = PathBuf::from(local_app_data);
            dirs_list.push(base.join("Android").join("Sdk").join("platform-tools"));
            dirs_list.push(base.join("Microsoft").join("WinGet").join("Links"));
        }
        if let Some(program_files) = std::env::var_os("PROGRAMFILES") {
            let pf = PathBuf::from(program_files);
            dirs_list.push(pf.join("scrcpy"));
            dirs_list.push(pf.join("platform-tools"));
            dirs_list.push(pf.join("Android").join("platform-tools"));
        }
    }

    dirs_list
}

/// Resolves an executable path by checking app local bin dir, PATH, and common OS paths.
pub fn resolve_binary(tool: &str) -> Option<String> {
    let trimmed = tool.trim();
    if trimmed.is_empty() {
        return None;
    }

    // If caller passed a direct path, check it directly.
    let direct = Path::new(trimmed);
    if direct.components().count() > 1 && direct.is_file() {
        return Some(direct.to_string_lossy().to_string());
    }

    let filename = binary_filename(trimmed);
    for dir in common_search_dirs() {
        let candidate = dir.join(&filename);
        if candidate.is_file() {
            return Some(candidate.to_string_lossy().to_string());
        }
    }

    None
}

fn extract_version(tool: &str, output: &str) -> Option<String> {
    let re = match tool {
        "adb" => Some(&*ADB_VERSION_RE),
        "scrcpy" => Some(&*SCRCPY_VERSION_RE),
        _ => None,
    };

    if let Some(regex) = re {
        if let Some(caps) = regex.captures(output) {
            if let Some(m) = caps.get(1) {
                return Some(m.as_str().trim().to_string());
            }
        }
    }

    output
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .map(str::to_string)
}

fn build_install_hints(tool: &str) -> Vec<InstallHint> {
    let os = std::env::consts::OS;
    match (os, tool) {
        ("windows", "adb") => vec![
            InstallHint {
                label: "WinGet (Google Platform Tools)".to_string(),
                command: "winget install --id Google.PlatformTools -e".to_string(),
                manager: "winget".to_string(),
            },
            InstallHint {
                label: "Portable ZIP (extract to App Bin Dir)".to_string(),
                command: format!(
                    "Download platform-tools-latest-windows.zip from developer.android.com and extract adb.exe to {}",
                    app_bin_dir()
                ),
                manager: "portable".to_string(),
            },
        ],
        ("windows", "scrcpy") => vec![
            InstallHint {
                label: "WinGet (Genymobile scrcpy)".to_string(),
                command: "winget install --id Genymobile.scrcpy -e".to_string(),
                manager: "winget".to_string(),
            },
            InstallHint {
                label: "Portable ZIP (extract to App Bin Dir)".to_string(),
                command: format!(
                    "Download scrcpy-win64 zip from github.com/Genymobile/scrcpy/releases and extract to {}",
                    app_bin_dir()
                ),
                manager: "portable".to_string(),
            },
        ],
        ("macos", "adb") => vec![InstallHint {
            label: "Homebrew (Android Platform Tools)".to_string(),
            command: "brew install --cask android-platform-tools".to_string(),
            manager: "brew".to_string(),
        }],
        ("macos", "scrcpy") => vec![InstallHint {
            label: "Homebrew (scrcpy)".to_string(),
            command: "brew install scrcpy".to_string(),
            manager: "brew".to_string(),
        }],
        ("linux", "adb") => vec![
            InstallHint {
                label: "apt (Debian/Ubuntu)".to_string(),
                command: "sudo apt install -y adb".to_string(),
                manager: "apt".to_string(),
            },
            InstallHint {
                label: "dnf (Fedora/RHEL)".to_string(),
                command: "sudo dnf install -y android-tools".to_string(),
                manager: "dnf".to_string(),
            },
            InstallHint {
                label: "pacman (Arch)".to_string(),
                command: "sudo pacman -S --noconfirm android-tools".to_string(),
                manager: "pacman".to_string(),
            },
        ],
        ("linux", "scrcpy") => vec![
            InstallHint {
                label: "apt (Debian/Ubuntu)".to_string(),
                command: "sudo apt install -y scrcpy".to_string(),
                manager: "apt".to_string(),
            },
            InstallHint {
                label: "dnf (Fedora/RHEL)".to_string(),
                command: "sudo dnf install -y scrcpy".to_string(),
                manager: "dnf".to_string(),
            },
            InstallHint {
                label: "pacman (Arch)".to_string(),
                command: "sudo pacman -S --noconfirm scrcpy".to_string(),
                manager: "pacman".to_string(),
            },
        ],
        _ => vec![InstallHint {
            label: format!("Manual install ({tool})"),
            command: format!("Place the {tool} binary in PATH or {}", app_bin_dir()),
            manager: "manual".to_string(),
        }],
    }
}

async fn probe_tool(tool: &str) -> ToolStatus {
    let hints = build_install_hints(tool);
    let Some(path) = resolve_binary(tool) else {
        return ToolStatus {
            name: tool.to_string(),
            installed: false,
            version: None,
            path: None,
            install_hints: hints,
        };
    };

    let mut cmd = Command::new(&path);
    cmd.arg("--version");
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    match cmd.output().await {
        Ok(output) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);
            let combined = if stdout.trim().is_empty() {
                stderr.as_ref()
            } else {
                stdout.as_ref()
            };
            let version = extract_version(tool, combined);
            ToolStatus {
                name: tool.to_string(),
                installed: output.status.success() || version.is_some(),
                version,
                path: Some(path),
                install_hints: hints,
            }
        }
        Err(_) => ToolStatus {
            name: tool.to_string(),
            installed: false,
            version: None,
            path: Some(path),
            install_hints: hints,
        },
    }
}

/// Checks OS environment and probes `adb` and `scrcpy`.
pub async fn check_environment() -> EnvStatus {
    let (adb, scrcpy) = tokio::join!(probe_tool("adb"), probe_tool("scrcpy"));
    let ready = adb.installed && scrcpy.installed;

    EnvStatus {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        adb,
        scrcpy,
        app_bin_dir: app_bin_dir(),
        ready,
    }
}
