use crate::adb::client::run_adb_shell;
use crate::models::CommandResult;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PermissionEntry {
    pub name: String,
    pub short_name: String,
    pub kind: String, // "runtime" | "install"
    pub granted: bool,
    pub flags: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppOpEntry {
    pub op: String,
    pub mode: String,
    pub time: Option<String>,
    pub reject_time: Option<String>,
    pub raw: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppPermissionsSnapshot {
    pub package_name: String,
    pub permissions: Vec<PermissionEntry>,
    pub app_ops: Vec<AppOpEntry>,
}

const VALID_APP_OP_MODES: [&str; 5] = ["allow", "ignore", "deny", "default", "foreground"];

fn validate_package_name(package_name: &str) -> Result<String, String> {
    let pkg = package_name.trim();
    if pkg.is_empty() {
        return Err("Package name cannot be empty".to_string());
    }
    if pkg.len() > 256 {
        return Err("Package name is too long".to_string());
    }
    if pkg.starts_with('-') || pkg.starts_with('.') || pkg.contains("..") {
        return Err(format!("Invalid package name: '{pkg}'"));
    }
    if !pkg
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-')
    {
        return Err(format!(
            "Package name contains unsafe characters: '{pkg}'"
        ));
    }
    Ok(pkg.to_string())
}

fn validate_permission_name(permission: &str) -> Result<String, String> {
    let perm = permission.trim();
    if perm.is_empty() {
        return Err("Permission name cannot be empty".to_string());
    }
    if perm.len() > 256 {
        return Err("Permission name is too long".to_string());
    }
    if !perm
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_')
    {
        return Err(format!(
            "Permission name contains unsafe characters: '{perm}'"
        ));
    }
    Ok(perm.to_string())
}

fn validate_op_name(op: &str) -> Result<String, String> {
    let trimmed = op.trim();
    if trimmed.is_empty() {
        return Err("AppOp name cannot be empty".to_string());
    }
    if trimmed.len() > 128 {
        return Err("AppOp name is too long".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == ':')
    {
        return Err(format!("AppOp name contains unsafe characters: '{trimmed}'"));
    }
    Ok(trimmed.to_string())
}

fn validate_app_op_mode(mode: &str) -> Result<String, String> {
    let lower = mode.trim().to_ascii_lowercase();
    if VALID_APP_OP_MODES.contains(&lower.as_str()) {
        Ok(lower)
    } else {
        Err(format!(
            "Invalid AppOp mode '{mode}'. Expected one of: {}",
            VALID_APP_OP_MODES.join(", ")
        ))
    }
}

fn short_permission_name(full: &str) -> String {
    full.rsplit('.').next().unwrap_or(full).to_string()
}

fn leading_spaces(line: &str) -> usize {
    line.chars().take_while(|c| c.is_whitespace()).count()
}

/// Parses `install permissions:` and `runtime permissions:` sections from `dumpsys package <pkg>`.
pub fn parse_dumpsys_permissions(output: &str) -> Vec<PermissionEntry> {
    let mut entries: Vec<PermissionEntry> = Vec::new();
    let mut seen: HashSet<(String, String)> = HashSet::new();
    let mut current_kind: Option<(&'static str, usize)> = None;

    for raw_line in output.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let indent = leading_spaces(raw_line);

        // Check for section headers
        let lower = trimmed.to_ascii_lowercase();
        if lower == "runtime permissions:" {
            current_kind = Some(("runtime", indent));
            continue;
        }
        if lower == "install permissions:" {
            current_kind = Some(("install", indent));
            continue;
        }

        if let Some((kind, header_indent)) = current_kind {
            if indent <= header_indent {
                // Exited the current permission section
                current_kind = None;
                continue;
            }

            // Lines look like:
            //   android.permission.CAMERA: granted=true, flags=[ USER_SET|USER_SENSITIVE_WHEN_GRANTED ]
            //   android.permission.INTERNET: granted=true
            let Some((name_part, rest)) = trimmed.split_once(':') else {
                continue;
            };
            let name = name_part.trim();
            if name.is_empty()
                || !name
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_')
            {
                continue;
            }

            let granted = if rest.contains("granted=true") {
                true
            } else if rest.contains("granted=false") {
                false
            } else {
                continue;
            };

            let flags = if let Some(idx) = rest.find("flags=[") {
                let after = &rest[idx + "flags=[".len()..];
                after
                    .split(']')
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_string()
            } else {
                String::new()
            };

            let key = (kind.to_string(), name.to_string());
            if seen.insert(key) {
                entries.push(PermissionEntry {
                    name: name.to_string(),
                    short_name: short_permission_name(name),
                    kind: kind.to_string(),
                    granted,
                    flags,
                });
            }
        }
    }

    // Runtime permissions first, then install permissions, sorted by name.
    entries.sort_by(|a, b| {
        let rank = |k: &str| if k == "runtime" { 0 } else { 1 };
        rank(&a.kind)
            .cmp(&rank(&b.kind))
            .then_with(|| a.name.cmp(&b.name))
    });

    entries
}

/// Parses lines from `appops get <pkg>`.
pub fn parse_appops(output: &str) -> Vec<AppOpEntry> {
    let mut entries: Vec<AppOpEntry> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for raw_line in output.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let lower = trimmed.to_ascii_lowercase();
        if lower == "no operations." || lower == "no operations" {
            continue;
        }

        // Strip optional "Uid mode: " prefix
        let body = trimmed
            .strip_prefix("Uid mode:")
            .map(str::trim)
            .unwrap_or(trimmed);

        let Some((op_part, rest_part)) = body.split_once(':') else {
            continue;
        };

        let op = op_part.trim();
        if op.is_empty()
            || !op
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == ':')
        {
            continue;
        }

        let mut segments = rest_part.split(';').map(str::trim);
        let mode = segments.next().unwrap_or("").trim().to_ascii_lowercase();
        if mode.is_empty() {
            continue;
        }

        let mut time: Option<String> = None;
        let mut reject_time: Option<String> = None;

        for seg in segments {
            if let Some(val) = seg.strip_prefix("time=") {
                let v = val.trim();
                if !v.is_empty() {
                    time = Some(v.to_string());
                }
            } else if let Some(val) = seg.strip_prefix("rejectTime=") {
                let v = val.trim();
                if !v.is_empty() {
                    reject_time = Some(v.to_string());
                }
            }
        }

        if seen.insert(op.to_string()) {
            entries.push(AppOpEntry {
                op: op.to_string(),
                mode,
                time,
                reject_time,
                raw: trimmed.to_string(),
            });
        }
    }

    entries.sort_by(|a, b| a.op.cmp(&b.op));
    entries
}

pub async fn get_app_permissions(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<AppPermissionsSnapshot, String> {
    let pkg = validate_package_name(package_name)?;

    let dumpsys_cmd = format!("dumpsys package {pkg}");
    let dumpsys_res = run_adb_shell(adb_bin, serial, &dumpsys_cmd).await?;
    if !dumpsys_res.success {
        return Err(dumpsys_res.message);
    }

    let appops_cmd = format!("appops get {pkg}");
    let appops_res = run_adb_shell(adb_bin, serial, &appops_cmd).await?;

    let permissions = parse_dumpsys_permissions(&dumpsys_res.stdout);
    let app_ops = if appops_res.success {
        parse_appops(&appops_res.stdout)
    } else {
        Vec::new()
    };

    Ok(AppPermissionsSnapshot {
        package_name: pkg,
        permissions,
        app_ops,
    })
}

pub async fn set_runtime_permission(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
    permission: &str,
    grant: bool,
) -> Result<CommandResult, String> {
    let pkg = validate_package_name(package_name)?;
    let perm = validate_permission_name(permission)?;
    let action = if grant { "grant" } else { "revoke" };
    let cmd = format!("pm {action} {pkg} {perm}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn reset_app_permissions(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<CommandResult, String> {
    let pkg = validate_package_name(package_name)?;
    let cmd = format!("pm reset-permissions {pkg}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn set_app_op(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
    op: &str,
    mode: &str,
) -> Result<CommandResult, String> {
    let pkg = validate_package_name(package_name)?;
    let op_name = validate_op_name(op)?;
    let valid_mode = validate_app_op_mode(mode)?;
    let cmd = format!("appops set {pkg} {op_name} {valid_mode}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn reset_app_ops(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<CommandResult, String> {
    let pkg = validate_package_name(package_name)?;
    let cmd = format!("appops reset {pkg}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_dumpsys_permissions() {
        let sample = "\
Package [com.example.app] (abc123):
  requested permissions:
    android.permission.CAMERA
    android.permission.INTERNET
  install permissions:
    android.permission.INTERNET: granted=true
    android.permission.ACCESS_NETWORK_STATE: granted=true
  User 0: ceDataInode=12345 installed=true
    gids=[3003]
    runtime permissions:
      android.permission.CAMERA: granted=true, flags=[ USER_SET|USER_SENSITIVE_WHEN_GRANTED ]
      android.permission.ACCESS_FINE_LOCATION: granted=false, flags=[ USER_SENSITIVE_WHEN_GRANTED|USER_SENSITIVE_WHEN_DENIED ]
      android.permission.POST_NOTIFICATIONS: granted=false
    disabledComponents:
      com.example.app.SomeService
";
        let perms = parse_dumpsys_permissions(sample);
        assert_eq!(perms.len(), 5);

        // Runtime permissions come first, sorted alphabetically
        assert_eq!(perms[0].name, "android.permission.ACCESS_FINE_LOCATION");
        assert_eq!(perms[0].short_name, "ACCESS_FINE_LOCATION");
        assert_eq!(perms[0].kind, "runtime");
        assert!(!perms[0].granted);
        assert_eq!(
            perms[0].flags,
            "USER_SENSITIVE_WHEN_GRANTED|USER_SENSITIVE_WHEN_DENIED"
        );

        assert_eq!(perms[1].name, "android.permission.CAMERA");
        assert_eq!(perms[1].kind, "runtime");
        assert!(perms[1].granted);
        assert_eq!(perms[1].flags, "USER_SET|USER_SENSITIVE_WHEN_GRANTED");

        assert_eq!(perms[2].name, "android.permission.POST_NOTIFICATIONS");
        assert_eq!(perms[2].kind, "runtime");
        assert!(!perms[2].granted);
        assert_eq!(perms[2].flags, "");

        // Install permissions follow
        assert_eq!(perms[3].name, "android.permission.ACCESS_NETWORK_STATE");
        assert_eq!(perms[3].kind, "install");
        assert!(perms[3].granted);

        assert_eq!(perms[4].name, "android.permission.INTERNET");
        assert_eq!(perms[4].kind, "install");
        assert!(perms[4].granted);
    }

    #[test]
    fn test_parse_appops() {
        let sample = "\
Uid mode: COARSE_LOCATION: foreground
FINE_LOCATION: allow; time=+2m30s123ms ago; rejectTime=+5d1h ago
CAMERA: ignore
POST_NOTIFICATIONS: deny; rejectTime=+10s ago
READ_CONTACTS: default; time=+1h ago; duration=+12ms
";
        let ops = parse_appops(sample);
        assert_eq!(ops.len(), 5);

        assert_eq!(ops[0].op, "CAMERA");
        assert_eq!(ops[0].mode, "ignore");
        assert_eq!(ops[0].time, None);
        assert_eq!(ops[0].reject_time, None);

        assert_eq!(ops[1].op, "COARSE_LOCATION");
        assert_eq!(ops[1].mode, "foreground");
        assert_eq!(ops[1].raw, "Uid mode: COARSE_LOCATION: foreground");

        assert_eq!(ops[2].op, "FINE_LOCATION");
        assert_eq!(ops[2].mode, "allow");
        assert_eq!(ops[2].time.as_deref(), Some("+2m30s123ms ago"));
        assert_eq!(ops[2].reject_time.as_deref(), Some("+5d1h ago"));

        assert_eq!(ops[3].op, "POST_NOTIFICATIONS");
        assert_eq!(ops[3].mode, "deny");
        assert_eq!(ops[3].reject_time.as_deref(), Some("+10s ago"));

        assert_eq!(ops[4].op, "READ_CONTACTS");
        assert_eq!(ops[4].mode, "default");
        assert_eq!(ops[4].time.as_deref(), Some("+1h ago"));
    }

    #[test]
    fn test_parse_appops_empty() {
        assert!(parse_appops("No operations.").is_empty());
        assert!(parse_appops("").is_empty());
    }

    #[test]
    fn test_validation_rejects_unsafe_inputs() {
        assert!(validate_package_name("com.example.app").is_ok());
        assert!(validate_package_name("com.example.app; rm -rf /").is_err());
        assert!(validate_package_name("-f").is_err());
        assert!(validate_package_name("").is_err());

        assert!(validate_permission_name("android.permission.CAMERA").is_ok());
        assert!(validate_permission_name("android.permission.CAMERA && id").is_err());

        assert!(validate_op_name("SYSTEM_ALERT_WINDOW").is_ok());
        assert!(validate_op_name("OP;whoami").is_err());

        assert!(validate_app_op_mode("allow").is_ok());
        assert!(validate_app_op_mode("FOREGROUND").is_ok());
        assert!(validate_app_op_mode("invalid").is_err());
    }
}
