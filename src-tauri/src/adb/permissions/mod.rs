mod parsers;

pub use parsers::{
    parse_appops, parse_dumpsys_permissions, AppOpEntry, AppPermissionsSnapshot, PermissionEntry,
};

use crate::adb::client::run_adb_shell;
use crate::models::CommandResult;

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
