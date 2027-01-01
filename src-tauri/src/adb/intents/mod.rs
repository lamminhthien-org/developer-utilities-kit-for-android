use serde::{Deserialize, Serialize};

mod builder;
mod exec;
mod parser;

pub use builder::*;
pub use exec::*;
pub use parser::*;

#[cfg(test)]
mod tests;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntentExtra {
    pub key: String,
    /// "string" | "bool" | "int" | "long" | "float"
    pub kind: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntentRequest {
    /// "deeplink" | "activity" | "broadcast"
    pub mode: String,
    pub uri: Option<String>,
    pub action: Option<String>,
    pub component: Option<String>,
    pub package: Option<String>,
    #[serde(default)]
    pub categories: Vec<String>,
    #[serde(default)]
    pub extras: Vec<IntentExtra>,
    pub flags: Option<String>,
    #[serde(default)]
    pub wait: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntentExecResult {
    pub success: bool,
    pub built_command: String,
    pub launch_state: Option<String>,
    pub total_time_ms: Option<i64>,
    pub wait_time_ms: Option<i64>,
    pub activity: Option<String>,
    pub stdout: String,
    pub stderr: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLinkDomain {
    pub domain: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLinkInfo {
    pub package_name: String,
    pub verification_state: Option<String>,
    pub domains: Vec<AppLinkDomain>,
    pub raw: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TopActivityInfo {
    pub package_name: Option<String>,
    pub activity: Option<String>,
    pub raw: String,
}
