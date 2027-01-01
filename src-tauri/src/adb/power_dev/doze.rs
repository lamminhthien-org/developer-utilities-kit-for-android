use serde::{Deserialize, Serialize};

use crate::adb::client::run_adb_shell;
use crate::models::CommandResult;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DozeStatus {
    pub deep_state: String,
    pub light_state: String,
    pub raw: String,
}

const VALID_STANDBY_BUCKETS: &[&str] = &[
    "active",
    "working_set",
    "frequent",
    "rare",
    "restricted",
];

fn validate_package_name(package_name: &str) -> Result<String, String> {
    let trimmed = package_name.trim();
    if trimmed.is_empty() {
        return Err("Package name cannot be empty".to_string());
    }
    let valid = trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'));
    if !valid {
        return Err(format!("Invalid package name: {trimmed}"));
    }
    Ok(trimmed.to_string())
}

fn extract_state_token(text: &str, key: &str) -> Option<String> {
    let idx = text.find(key)?;
    let rest = &text[idx + key.len()..];
    let token: String = rest
        .chars()
        .take_while(|c| !c.is_whitespace() && *c != ',' && *c != ';')
        .collect();
    if token.is_empty() {
        None
    } else {
        Some(token)
    }
}

fn parse_doze_status(raw: &str) -> DozeStatus {
    let deep_state = extract_state_token(raw, "mState=").unwrap_or_else(|| "UNKNOWN".to_string());
    let light_state =
        extract_state_token(raw, "mLightState=").unwrap_or_else(|| "UNKNOWN".to_string());

    DozeStatus {
        deep_state,
        light_state,
        raw: raw.to_string(),
    }
}

fn parse_standby_bucket(raw: &str) -> String {
    let token = raw
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or("")
        .to_ascii_lowercase();

    match token.as_str() {
        "5" | "exempted" => "exempted".to_string(),
        "10" | "active" => "active".to_string(),
        "20" | "working_set" => "working_set".to_string(),
        "30" | "frequent" => "frequent".to_string(),
        "40" | "rare" => "rare".to_string(),
        "45" | "restricted" => "restricted".to_string(),
        "50" | "never" => "never".to_string(),
        "" => "unknown".to_string(),
        other => other.to_string(),
    }
}

pub async fn get_doze_status(adb_bin: &str, serial: &str) -> Result<DozeStatus, String> {
    let res = run_adb_shell(adb_bin, serial, "dumpsys deviceidle").await?;
    if !res.success {
        return Err(res.message);
    }
    Ok(parse_doze_status(&res.stdout))
}

pub async fn set_doze_action(
    adb_bin: &str,
    serial: &str,
    action: &str,
) -> Result<CommandResult, String> {
    let cmd = match action.trim() {
        "force_idle" => "dumpsys deviceidle force-idle",
        "step" => "dumpsys deviceidle step",
        "unforce" => "dumpsys deviceidle unforce",
        "enable" => "dumpsys deviceidle enable",
        "disable" => "dumpsys deviceidle disable",
        other => return Err(format!("Unsupported doze action: {other}")),
    };
    run_adb_shell(adb_bin, serial, cmd).await
}

pub async fn set_doze_whitelist(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
    add: bool,
) -> Result<CommandResult, String> {
    let pkg = validate_package_name(package_name)?;
    let prefix = if add { "+" } else { "-" };
    let cmd = format!("dumpsys deviceidle whitelist {prefix}{pkg}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn get_standby_bucket(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<String, String> {
    let pkg = validate_package_name(package_name)?;
    let cmd = format!("am get-standby-bucket {pkg}");
    let res = run_adb_shell(adb_bin, serial, &cmd).await?;
    if !res.success {
        return Err(res.message);
    }
    Ok(parse_standby_bucket(&res.stdout))
}

pub async fn set_standby_bucket(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
    bucket: &str,
) -> Result<CommandResult, String> {
    let pkg = validate_package_name(package_name)?;
    let normalized = bucket.trim().to_ascii_lowercase();
    if !VALID_STANDBY_BUCKETS.contains(&normalized.as_str()) {
        return Err(format!(
            "Invalid standby bucket '{bucket}'. Expected one of: {}",
            VALID_STANDBY_BUCKETS.join(", ")
        ));
    }
    let cmd = format!("am set-standby-bucket {pkg} {normalized}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_doze_dumpsys_states() {
        let sample = "\
  mLightEnabled=true  mDeepEnabled=true
  mState=IDLE mLightState=ACTIVE
  mInactiveTimeout=+30m0s0ms
";
        let parsed = parse_doze_status(sample);
        assert_eq!(parsed.deep_state, "IDLE");
        assert_eq!(parsed.light_state, "ACTIVE");
    }

    #[test]
    fn parses_doze_dumpsys_unknown_fallback() {
        let parsed = parse_doze_status("no state info here");
        assert_eq!(parsed.deep_state, "UNKNOWN");
        assert_eq!(parsed.light_state, "UNKNOWN");
    }

    #[test]
    fn parses_standby_bucket_codes_and_names() {
        assert_eq!(parse_standby_bucket("5\n"), "exempted");
        assert_eq!(parse_standby_bucket("10"), "active");
        assert_eq!(parse_standby_bucket("20"), "working_set");
        assert_eq!(parse_standby_bucket("30"), "frequent");
        assert_eq!(parse_standby_bucket("40"), "rare");
        assert_eq!(parse_standby_bucket("45"), "restricted");
        assert_eq!(parse_standby_bucket("50"), "never");
        assert_eq!(parse_standby_bucket("WORKING_SET\n"), "working_set");
        assert_eq!(parse_standby_bucket(""), "unknown");
    }

    #[test]
    fn validates_package_names() {
        assert_eq!(
            validate_package_name("com.example.app_1").unwrap(),
            "com.example.app_1"
        );
        assert!(validate_package_name("").is_err());
        assert!(validate_package_name("com.example; rm -rf /").is_err());
    }
}
