use crate::adb::client::run_adb_shell;
use crate::models::CommandResult;

use super::builder::{build_am_command, shell_quote};
use super::parser::{has_am_error, parse_am_start_output, parse_app_links, parse_top_activity};
use super::{AppLinkInfo, IntentExecResult, IntentRequest, TopActivityInfo};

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
    // Filter on-device so we transfer ~300 bytes instead of several MB of dumpsys output.
    let fast_cmd = "dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity|ResumedActivity|mFocusedApp' | head -n 8";
    if let Ok(res) = run_adb_shell(adb_bin, serial, fast_cmd).await {
        let info = parse_top_activity(&res.stdout);
        if info.activity.is_some() || info.package_name.is_some() {
            return Ok(info);
        }
    }

    let res = run_adb_shell(adb_bin, serial, "dumpsys activity activities").await?;
    let source = if !res.stdout.is_empty() {
        &res.stdout
    } else {
        &res.stderr
    };
    Ok(parse_top_activity(source))
}
