/// Validates an Android package name to prevent shell injection.
pub fn validate_package_name(package_name: &str) -> Result<&str, String> {
    let trimmed = package_name.trim();
    if trimmed.is_empty() {
        return Err("Package name cannot be empty.".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_')
    {
        return Err(format!("Invalid package name: '{trimmed}'"));
    }
    Ok(trimmed)
}

/// Safely single-quotes a string for POSIX shells on Android.
pub fn shell_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

/// Normalizes a device or app-sandbox path.
pub fn normalize_path(path: &str, is_sandbox: bool) -> String {
    let trimmed = path.trim();
    if is_sandbox {
        if trimmed.is_empty() || trimmed == "." || trimmed == "./" {
            return ".".to_string();
        }
        let is_abs = trimmed.starts_with('/');
        let mut parts: Vec<&str> = Vec::new();
        for seg in trimmed.split('/') {
            if seg.is_empty() || seg == "." {
                continue;
            }
            parts.push(seg);
        }
        if parts.is_empty() {
            return if is_abs {
                "/".to_string()
            } else {
                ".".to_string()
            };
        }
        if is_abs {
            format!("/{}", parts.join("/"))
        } else {
            parts.join("/")
        }
    } else {
        if trimmed.is_empty() || trimmed == "/" {
            return "/".to_string();
        }
        let parts: Vec<&str> = trimmed
            .split('/')
            .filter(|seg| !seg.is_empty() && *seg != ".")
            .collect();
        if parts.is_empty() {
            "/".to_string()
        } else {
            format!("/{}", parts.join("/"))
        }
    }
}

/// Joins a base directory path and a child entry name.
pub fn join_path(base: &str, name: &str, is_sandbox: bool) -> String {
    let clean_name = name.trim_matches('/');
    if is_sandbox {
        let norm_base = normalize_path(base, true);
        if norm_base == "." {
            clean_name.to_string()
        } else if norm_base == "/" {
            format!("/{clean_name}")
        } else {
            format!("{norm_base}/{clean_name}")
        }
    } else {
        let norm_base = normalize_path(base, false);
        if norm_base == "/" {
            format!("/{clean_name}")
        } else {
            format!("{norm_base}/{clean_name}")
        }
    }
}

/// Validates a target path before executing `rm -rf`.
pub fn validate_delete_path(path: &str, is_sandbox: bool) -> Result<String, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Refusing to delete an empty path.".to_string());
    }
    let normalized = normalize_path(trimmed, is_sandbox);
    if normalized == "/" || normalized == "." || normalized == ".." {
        return Err(format!("Refusing to delete protected root path '{normalized}'."));
    }
    if normalized
        .split('/')
        .all(|seg| seg.is_empty() || seg == "." || seg == "..")
    {
        return Err(format!("Refusing to delete unsafe path '{normalized}'."));
    }
    Ok(normalized)
}

pub(super) fn is_not_debuggable_message(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    lower.contains("not debuggable") || lower.contains("package is not debuggable")
}
