use serde::{Deserialize, Serialize};

mod ops;
mod parser;
mod path;

pub use ops::*;
pub use parser::*;
pub use path::*;

#[cfg(test)]
mod tests;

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
