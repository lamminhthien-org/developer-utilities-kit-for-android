use crate::adb::client::run_adb_shell;
use crate::models::CommandResult;
use serde::{Deserialize, Serialize};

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

/// Safely quotes a string for POSIX `sh` execution inside `adb shell`.
/// Leaves simple safe tokens unquoted so generated commands remain readable.
pub fn shell_quote(value: &str) -> String {
    if !value.is_empty()
        && value.bytes().all(|b| {
            b.is_ascii_alphanumeric()
                || matches!(b, b'_' | b'-' | b'.' | b'/' | b':' | b'=' | b'+')
        })
    {
        return value.to_string();
    }
    let escaped = value.replace('\'', "'\\''");
    format!("'{escaped}'")
}

fn non_empty(opt: &Option<String>) -> Option<&str> {
    opt.as_deref().map(str::trim).filter(|s| !s.is_empty())
}

/// Builds the `am ...` shell command (without leading `adb -s <serial> shell`).
pub fn build_am_command(req: &IntentRequest) -> Result<String, String> {
    let mode = req.mode.trim().to_ascii_lowercase();
    let mut parts: Vec<String> = Vec::new();

    match mode.as_str() {
        "deeplink" => {
            let uri = non_empty(&req.uri)
                .ok_or_else(|| "URI is required for deeplink mode.".to_string())?;
            parts.push("am".to_string());
            parts.push("start".to_string());
            if req.wait {
                parts.push("-W".to_string());
            }
            let action = non_empty(&req.action).unwrap_or("android.intent.action.VIEW");
            parts.push("-a".to_string());
            parts.push(shell_quote(action));
            parts.push("-d".to_string());
            parts.push(shell_quote(uri));
        }
        "activity" => {
            parts.push("am".to_string());
            parts.push("start".to_string());
            if req.wait {
                parts.push("-W".to_string());
            }
            if let Some(action) = non_empty(&req.action) {
                parts.push("-a".to_string());
                parts.push(shell_quote(action));
            }
            if let Some(uri) = non_empty(&req.uri) {
                parts.push("-d".to_string());
                parts.push(shell_quote(uri));
            }
        }
        "broadcast" => {
            parts.push("am".to_string());
            parts.push("broadcast".to_string());
            if let Some(action) = non_empty(&req.action) {
                parts.push("-a".to_string());
                parts.push(shell_quote(action));
            }
            if let Some(uri) = non_empty(&req.uri) {
                parts.push("-d".to_string());
                parts.push(shell_quote(uri));
            }
        }
        other => {
            return Err(format!(
                "Unsupported intent mode '{other}'. Expected 'deeplink', 'activity', or 'broadcast'."
            ));
        }
    }

    if let Some(component) = non_empty(&req.component) {
        parts.push("-n".to_string());
        parts.push(shell_quote(component));
    }

    if let Some(package) = non_empty(&req.package) {
        parts.push("-p".to_string());
        parts.push(shell_quote(package));
    }

    for cat in &req.categories {
        let trimmed = cat.trim();
        if !trimmed.is_empty() {
            parts.push("-c".to_string());
            parts.push(shell_quote(trimmed));
        }
    }

    for extra in &req.extras {
        let key = extra.key.trim();
        if key.is_empty() {
            continue;
        }
        let val = extra.value.trim();
        match extra.kind.trim().to_ascii_lowercase().as_str() {
            "string" | "str" | "s" => {
                parts.push("--es".to_string());
                parts.push(shell_quote(key));
                parts.push(shell_quote(&extra.value));
            }
            "bool" | "boolean" | "z" => {
                let normalized = match val.to_ascii_lowercase().as_str() {
                    "true" | "1" | "yes" => "true",
                    "false" | "0" | "no" => "false",
                    _ => {
                        return Err(format!(
                            "Invalid boolean extra '{key}': '{val}'. Use true or false."
                        ));
                    }
                };
                parts.push("--ez".to_string());
                parts.push(shell_quote(key));
                parts.push(normalized.to_string());
            }
            "int" | "integer" | "i" => {
                val.parse::<i32>().map_err(|_| {
                    format!("Invalid int extra '{key}': '{val}'.")
                })?;
                parts.push("--ei".to_string());
                parts.push(shell_quote(key));
                parts.push(val.to_string());
            }
            "long" | "l" => {
                val.parse::<i64>().map_err(|_| {
                    format!("Invalid long extra '{key}': '{val}'.")
                })?;
                parts.push("--el".to_string());
                parts.push(shell_quote(key));
                parts.push(val.to_string());
            }
            "float" | "f" => {
                val.parse::<f64>().map_err(|_| {
                    format!("Invalid float extra '{key}': '{val}'.")
                })?;
                parts.push("--ef".to_string());
                parts.push(shell_quote(key));
                parts.push(val.to_string());
            }
            other => {
                return Err(format!(
                    "Unsupported extra kind '{other}' for key '{key}'."
                ));
            }
        }
    }

    if let Some(flags) = non_empty(&req.flags) {
        let tokens: Vec<&str> = flags.split_whitespace().collect();
        if tokens.len() == 1 && !tokens[0].starts_with('-') {
            parts.push("-f".to_string());
            parts.push(shell_quote(tokens[0]));
        } else {
            for tok in tokens {
                parts.push(shell_quote(tok));
            }
        }
    }

    if mode != "deeplink"
        && non_empty(&req.uri).is_none()
        && non_empty(&req.action).is_none()
        && non_empty(&req.component).is_none()
        && non_empty(&req.package).is_none()
    {
        return Err(
            "Provide at least an action, component, URI, or target package.".to_string(),
        );
    }

    Ok(parts.join(" "))
}

/// Parses `am start -W` timing and activity output.
/// Returns `(launch_state, total_time_ms, wait_time_ms, activity)`.
pub fn parse_am_start_output(
    stdout: &str,
) -> (Option<String>, Option<i64>, Option<i64>, Option<String>) {
    let mut launch_state = None;
    let mut total_time_ms = None;
    let mut wait_time_ms = None;
    let mut activity = None;

    for raw_line in stdout.lines() {
        let line = raw_line.trim();
        if let Some(rest) = line.strip_prefix("LaunchState:") {
            let v = rest.trim();
            if !v.is_empty() {
                launch_state = Some(v.to_string());
            }
        } else if let Some(rest) = line.strip_prefix("TotalTime:") {
            if let Ok(n) = rest.trim().parse::<i64>() {
                total_time_ms = Some(n);
            }
        } else if let Some(rest) = line.strip_prefix("WaitTime:") {
            if let Ok(n) = rest.trim().parse::<i64>() {
                wait_time_ms = Some(n);
            }
        } else if let Some(rest) = line.strip_prefix("Activity:") {
            let v = rest.trim();
            if !v.is_empty() {
                activity = Some(v.to_string());
            }
        }
    }

    (launch_state, total_time_ms, wait_time_ms, activity)
}

fn has_am_error(stdout: &str, stderr: &str) -> bool {
    let combined = format!("{stdout}\n{stderr}");
    combined.lines().any(|line| {
        let trimmed = line.trim();
        trimmed.starts_with("Error:")
            || trimmed.starts_with("Error type ")
            || trimmed.contains("SecurityException")
            || trimmed.contains("ActivityNotFoundException")
    })
}

/// Parses output of `pm get-app-links <package_name>`.
pub fn parse_app_links(pkg: &str, raw: &str) -> AppLinkInfo {
    let mut domains: Vec<AppLinkDomain> = Vec::new();
    let mut verification_state: Option<String> = None;
    let mut in_domain_section = false;

    for raw_line in raw.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            continue;
        }

        if let Some(rest) = trimmed.strip_prefix("Domain verification state:") {
            in_domain_section = true;
            let inline = rest.trim();
            if !inline.is_empty() {
                verification_state = Some(inline.to_string());
            }
            continue;
        }

        // Skip metadata headers
        if trimmed.starts_with("ID:")
            || trimmed.starts_with("Signatures:")
            || trimmed.starts_with("User ")
            || trimmed == format!("{pkg}:")
            || (trimmed.ends_with(':') && !trimmed.contains(' '))
        {
            if trimmed.starts_with("User ") {
                in_domain_section = false;
            }
            continue;
        }

        if in_domain_section {
            if let Some((dom, status)) = trimmed.split_once(':') {
                let domain = dom.trim();
                let status = status.trim();
                if !domain.is_empty() && !status.is_empty() && !domain.contains(' ') {
                    domains.push(AppLinkDomain {
                        domain: domain.to_string(),
                        status: status.to_string(),
                    });
                }
            }
        }
    }

    if verification_state.is_none() && !domains.is_empty() {
        let all_verified = domains
            .iter()
            .all(|d| d.status.eq_ignore_ascii_case("verified"));
        let any_verified = domains
            .iter()
            .any(|d| d.status.eq_ignore_ascii_case("verified"));
        verification_state = Some(if all_verified {
            "verified".to_string()
        } else if any_verified {
            "partial".to_string()
        } else {
            "unverified".to_string()
        });
    }

    AppLinkInfo {
        package_name: pkg.to_string(),
        verification_state,
        domains,
        raw: raw.to_string(),
    }
}

/// Parses `dumpsys activity activities` output for the top resumed/focused activity.
pub fn parse_top_activity(raw: &str) -> TopActivityInfo {
    let markers = [
        "topResumedActivity=",
        "mResumedActivity:",
        "ResumedActivity:",
        "mFocusedActivity:",
        "mFocusedApp=",
    ];

    for marker in markers {
        for line in raw.lines() {
            let trimmed = line.trim();
            if let Some(idx) = trimmed.find(marker) {
                let after = &trimmed[idx + marker.len()..];
                if let Some(component) = extract_component_token(after) {
                    let pkg = component
                        .split('/')
                        .next()
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string());
                    return TopActivityInfo {
                        package_name: pkg,
                        activity: Some(component),
                        raw: trimmed.to_string(),
                    };
                }
            }
        }
    }

    TopActivityInfo {
        package_name: None,
        activity: None,
        raw: raw.lines().next().unwrap_or("").trim().to_string(),
    }
}

fn extract_component_token(text: &str) -> Option<String> {
    let cleaned = text.trim_start_matches([' ', '{', '}']);
    for token in cleaned.split_whitespace() {
        let candidate = token.trim_matches(['{', '}', ',']);
        if candidate.contains('/') {
            let mut split = candidate.splitn(2, '/');
            let pkg = split.next().unwrap_or("");
            let act = split.next().unwrap_or("");
            if !pkg.is_empty() && !act.is_empty() && pkg.contains('.') {
                return Some(candidate.to_string());
            }
        }
    }
    None
}

/// Sends a deep link, activity launch, or broadcast intent via `adb shell am ...`.
pub async fn send_intent(
    adb_bin: &str,
    serial: &str,
    req: &IntentRequest,
) -> Result<IntentExecResult, String> {
    let built_command = build_am_command(req)?;
    let res = run_adb_shell(adb_bin, serial, &built_command).await?;
    let (launch_state, total_time_ms, wait_time_ms, activity) =
        parse_am_start_output(&res.stdout);
    let failed = !res.success || has_am_error(&res.stdout, &res.stderr);

    let message = if failed {
        if !res.stderr.is_empty() {
            res.stderr.clone()
        } else if !res.stdout.is_empty() {
            res.stdout.clone()
        } else {
            res.message.clone()
        }
    } else if let Some(ref act) = activity {
        if let Some(total) = total_time_ms {
            format!("Launched {act} ({total} ms)")
        } else {
            format!("Launched {act}")
        }
    } else if !res.stdout.is_empty() {
        res.stdout.clone()
    } else {
        "Intent sent successfully".to_string()
    };

    Ok(IntentExecResult {
        success: !failed,
        built_command,
        launch_state,
        total_time_ms,
        wait_time_ms,
        activity,
        stdout: res.stdout,
        stderr: res.stderr,
        message,
    })
}

/// Runs `pm get-app-links <package_name>` and parses domain verification statuses.
pub async fn get_app_links(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<AppLinkInfo, String> {
    let pkg = package_name.trim();
    if pkg.is_empty() {
        return Err("Package name is required.".to_string());
    }
    let cmd = format!("pm get-app-links {}", shell_quote(pkg));
    let res = run_adb_shell(adb_bin, serial, &cmd).await?;
    let raw = if !res.stdout.is_empty() {
        res.stdout
    } else {
        res.stderr
    };
    Ok(parse_app_links(pkg, &raw))
}

/// Runs `pm verify-app-links --re-verify <package_name>`.
pub async fn verify_app_links(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<CommandResult, String> {
    let pkg = package_name.trim();
    if pkg.is_empty() {
        return Err("Package name is required.".to_string());
    }
    let cmd = format!("pm verify-app-links --re-verify {}", shell_quote(pkg));
    run_adb_shell(adb_bin, serial, &cmd).await
}

/// Queries `dumpsys activity activities` and extracts the top resumed activity.
pub async fn get_top_activity(adb_bin: &str, serial: &str) -> Result<TopActivityInfo, String> {
    let res = run_adb_shell(adb_bin, serial, "dumpsys activity activities").await?;
    let source = if !res.stdout.is_empty() {
        &res.stdout
    } else {
        &res.stderr
    };
    Ok(parse_top_activity(source))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn empty_req(mode: &str) -> IntentRequest {
        IntentRequest {
            mode: mode.to_string(),
            uri: None,
            action: None,
            component: None,
            package: None,
            categories: Vec::new(),
            extras: Vec::new(),
            flags: None,
            wait: false,
        }
    }

    #[test]
    fn builds_deeplink_with_wait_and_quoting() {
        let mut req = empty_req("deeplink");
        req.uri = Some("https://example.com/item?id=42&ref=abc".to_string());
        req.package = Some("com.example.app".to_string());
        req.wait = true;

        let cmd = build_am_command(&req).unwrap();
        assert_eq!(
            cmd,
            "am start -W -a android.intent.action.VIEW -d 'https://example.com/item?id=42&ref=abc' -p com.example.app"
        );
    }

    #[test]
    fn deeplink_requires_uri() {
        let req = empty_req("deeplink");
        assert!(build_am_command(&req).is_err());
    }

    #[test]
    fn builds_activity_with_typed_extras_and_flags() {
        let mut req = empty_req("activity");
        req.component = Some("com.example.app/.MainActivity".to_string());
        req.action = Some("android.intent.action.MAIN".to_string());
        req.categories = vec!["android.intent.category.LAUNCHER".to_string()];
        req.flags = Some("0x10000000".to_string());
        req.wait = true;
        req.extras = vec![
            IntentExtra {
                key: "name".to_string(),
                kind: "string".to_string(),
                value: "hello world".to_string(),
            },
            IntentExtra {
                key: "debug".to_string(),
                kind: "bool".to_string(),
                value: "true".to_string(),
            },
            IntentExtra {
                key: "count".to_string(),
                kind: "int".to_string(),
                value: "7".to_string(),
            },
            IntentExtra {
                key: "id".to_string(),
                kind: "long".to_string(),
                value: "9999999999".to_string(),
            },
            IntentExtra {
                key: "ratio".to_string(),
                kind: "float".to_string(),
                value: "1.5".to_string(),
            },
        ];

        let cmd = build_am_command(&req).unwrap();
        assert_eq!(
            cmd,
            "am start -W -a android.intent.action.MAIN -n com.example.app/.MainActivity -c android.intent.category.LAUNCHER --es name 'hello world' --ez debug true --ei count 7 --el id 9999999999 --ef ratio 1.5 -f 0x10000000"
        );
    }

    #[test]
    fn builds_broadcast_command() {
        let mut req = empty_req("broadcast");
        req.action = Some("com.example.CUSTOM_EVENT".to_string());
        req.package = Some("com.example.app".to_string());
        req.extras = vec![IntentExtra {
            key: "flag".to_string(),
            kind: "bool".to_string(),
            value: "false".to_string(),
        }];

        let cmd = build_am_command(&req).unwrap();
        assert_eq!(
            cmd,
            "am broadcast -a com.example.CUSTOM_EVENT -p com.example.app --ez flag false"
        );
    }

    #[test]
    fn rejects_invalid_extra_values() {
        let mut req = empty_req("broadcast");
        req.action = Some("com.example.EVT".to_string());
        req.extras = vec![IntentExtra {
            key: "bad_int".to_string(),
            kind: "int".to_string(),
            value: "abc".to_string(),
        }];
        assert!(build_am_command(&req).is_err());

        req.extras = vec![IntentExtra {
            key: "bad_bool".to_string(),
            kind: "bool".to_string(),
            value: "maybe".to_string(),
        }];
        assert!(build_am_command(&req).is_err());
    }

    #[test]
    fn shell_quote_escapes_single_quotes() {
        assert_eq!(shell_quote("simple"), "simple");
        assert_eq!(shell_quote("a'b;c"), "'a'\\''b;c'");
    }

    #[test]
    fn parses_am_start_wait_output() {
        let sample = "\
Starting: Intent { act=android.intent.action.VIEW dat=myapp://home }
Status: ok
LaunchState: COLD
Activity: com.example.app/.HomeActivity
TotalTime: 412
WaitTime: 425
Complete";

        let (state, total, wait, act) = parse_am_start_output(sample);
        assert_eq!(state.as_deref(), Some("COLD"));
        assert_eq!(total, Some(412));
        assert_eq!(wait, Some(425));
        assert_eq!(act.as_deref(), Some("com.example.app/.HomeActivity"));
    }

    #[test]
    fn detects_am_error_lines() {
        assert!(has_am_error(
            "Error: Activity not started, unable to resolve Intent",
            ""
        ));
        assert!(has_am_error("Error type 3\nError: Activity class does not exist.", ""));
        assert!(!has_am_error("Status: ok\nLaunchState: HOT", ""));
    }

    #[test]
    fn parses_app_links_output() {
        let raw = "\
  com.example.app:
    ID: 12345678-abcd-ef01-2345-6789abcdef01
    Signatures: [AA:BB:CC]
    Domain verification state:
      example.com: verified
      beta.example.com: 1024
      legacy.example.com: none";

        let info = parse_app_links("com.example.app", raw);
        assert_eq!(info.package_name, "com.example.app");
        assert_eq!(info.verification_state.as_deref(), Some("partial"));
        assert_eq!(info.domains.len(), 3);
        assert_eq!(info.domains[0].domain, "example.com");
        assert_eq!(info.domains[0].status, "verified");
        assert_eq!(info.domains[1].status, "1024");
    }

    #[test]
    fn parses_top_resumed_activity() {
        let raw_new = "\
  topResumedActivity=ActivityRecord{a1b2c3 u0 com.example.app/.MainActivity t123}";
        let info = parse_top_activity(raw_new);
        assert_eq!(info.package_name.as_deref(), Some("com.example.app"));
        assert_eq!(info.activity.as_deref(), Some("com.example.app/.MainActivity"));

        let raw_old = "\
    mResumedActivity: ActivityRecord{998877 u0 com.other.pkg/com.other.pkg.DetailActivity t5}";
        let info2 = parse_top_activity(raw_old);
        assert_eq!(info2.package_name.as_deref(), Some("com.other.pkg"));
        assert_eq!(
            info2.activity.as_deref(),
            Some("com.other.pkg/com.other.pkg.DetailActivity")
        );
    }
}
