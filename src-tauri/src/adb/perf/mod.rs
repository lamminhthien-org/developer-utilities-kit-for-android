use serde::{Deserialize, Serialize};
use std::path::PathBuf;

mod commands;
mod parsers;

#[cfg(test)]
mod tests;

pub use commands::*;
pub use parsers::*;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppExitReason {
    pub pid: Option<i32>,
    pub process: String,
    pub timestamp: String,
    pub reason: String,
    pub subreason: Option<String>,
    pub status: Option<i32>,
    pub importance: Option<String>,
    pub pss: Option<String>,
    pub rss: Option<String>,
    pub description: Option<String>,
    pub raw: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GfxFrameBucket {
    pub range_ms: String,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GfxInfoSummary {
    pub package_name: String,
    pub total_frames: u64,
    pub janky_frames: u64,
    pub janky_percent: f64,
    pub p50_ms: Option<f64>,
    pub p90_ms: Option<f64>,
    pub p95_ms: Option<f64>,
    pub p99_ms: Option<f64>,
    pub histogram: Vec<GfxFrameBucket>,
    pub raw_summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PerfRenderFlags {
    pub overdraw: String,
    pub profile_mode: String,
}

pub(crate) fn validate_package_name(package_name: &str) -> Result<&str, String> {
    let trimmed = package_name.trim();
    if trimmed.is_empty() {
        return Err("Package name cannot be empty.".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == ':')
    {
        return Err(format!("Invalid package name: {trimmed}"));
    }
    Ok(trimmed)
}

pub(crate) fn ensure_parent_dir(save_path: &str) -> Result<(), String> {
    let path = PathBuf::from(save_path.trim());
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create directory {}: {e}", parent.display()))?;
        }
    }
    Ok(())
}
