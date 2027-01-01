use super::IntentRequest;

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
