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
