use super::{AppLinkDomain, AppLinkInfo, TopActivityInfo};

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

pub(super) fn has_am_error(stdout: &str, stderr: &str) -> bool {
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
