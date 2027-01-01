use super::path::join_path;
use super::DeviceFileEntry;

fn is_iso_date(token: &str) -> bool {
    let bytes = token.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit())
}

fn is_time_token(token: &str) -> bool {
    let bytes = token.as_bytes();
    (bytes.len() == 5
        && bytes[2] == b':'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 2 || b.is_ascii_digit()))
        || (bytes.len() == 8
            && bytes[2] == b':'
            && bytes[5] == b':'
            && bytes
                .iter()
                .enumerate()
                .all(|(i, b)| i == 2 || i == 5 || b.is_ascii_digit()))
}

fn is_month_abbr(token: &str) -> bool {
    matches!(
        token,
        "Jan"
            | "Feb"
            | "Mar"
            | "Apr"
            | "May"
            | "Jun"
            | "Jul"
            | "Aug"
            | "Sep"
            | "Oct"
            | "Nov"
            | "Dec"
    )
}

fn is_permission_token(token: &str) -> bool {
    let bytes = token.as_bytes();
    if bytes.len() < 10 {
        return false;
    }
    matches!(bytes[0], b'-' | b'd' | b'l' | b'c' | b'b' | b'p' | b's')
        && bytes[1..10].iter().all(|b| {
            matches!(
                b,
                b'r' | b'w' | b'x' | b'-' | b's' | b'S' | b't' | b'T'
            )
        })
}

/// Returns the byte offset immediately after the `n`-th whitespace-separated token.
fn slice_after_token(line: &str, token_index: usize) -> Option<&str> {
    let mut in_token = false;
    let mut current_idx: Option<usize> = None;

    for (i, ch) in line.char_indices() {
        if ch.is_whitespace() {
            if in_token {
                in_token = false;
                if current_idx == Some(token_index) {
                    return Some(line[i..].trim_start());
                }
            }
        } else if !in_token {
            in_token = true;
            current_idx = Some(match current_idx {
                None => 0,
                Some(idx) => idx + 1,
            });
        }
    }
    None
}

/// Parses Android `ls -la` output into sorted `DeviceFileEntry` records.
pub fn parse_ls_la_output(
    output: &str,
    base_path: &str,
    is_sandbox: bool,
) -> Vec<DeviceFileEntry> {
    let mut entries = Vec::new();

    for raw_line in output.lines() {
        let line = raw_line.trim_end();
        if line.is_empty() || line.starts_with("total ") {
            continue;
        }

        let tokens: Vec<&str> = line.split_whitespace().collect();
        if tokens.len() < 6 {
            continue;
        }

        let perms = tokens[0];
        if !is_permission_token(perms) {
            continue;
        }

        let is_dir = perms.starts_with('d');
        let is_symlink = perms.starts_with('l');

        // Toybox / Android format: perms links owner group size YYYY-MM-DD HH:MM name
        let (size_bytes, modified, raw_name) =
            if let Some(date_idx) = tokens.iter().position(|t| is_iso_date(t)) {
                if date_idx + 1 >= tokens.len() {
                    continue;
                }
                let time_idx = if is_time_token(tokens[date_idx + 1]) {
                    date_idx + 1
                } else {
                    date_idx
                };
                let size = if date_idx > 0 && !is_dir {
                    tokens[date_idx - 1].parse::<u64>().ok()
                } else {
                    None
                };
                let mod_str = if time_idx > date_idx {
                    format!("{} {}", tokens[date_idx], tokens[time_idx])
                } else {
                    tokens[date_idx].to_string()
                };
                let Some(name_part) = slice_after_token(line, time_idx) else {
                    continue;
                };
                (size, mod_str, name_part)
            } else if tokens.len() >= 9 && is_month_abbr(tokens[5]) {
                // Classic POSIX / busybox format: perms links owner group size Mon DD HH:MM/YYYY name
                let size = if !is_dir {
                    tokens[4].parse::<u64>().ok()
                } else {
                    None
                };
                let mod_str = format!("{} {} {}", tokens[5], tokens[6], tokens[7]);
                let Some(name_part) = slice_after_token(line, 7) else {
                    continue;
                };
                (size, mod_str, name_part)
            } else {
                continue;
            };

        let name = if is_symlink {
            raw_name
                .split_once(" -> ")
                .map(|(n, _)| n)
                .unwrap_or(raw_name)
                .trim()
        } else {
            raw_name.trim()
        };

        if name.is_empty() || name == "." || name == ".." {
            continue;
        }

        let full_path = join_path(base_path, name, is_sandbox);
        entries.push(DeviceFileEntry {
            name: name.to_string(),
            path: full_path,
            is_dir,
            is_symlink,
            size_bytes,
            permissions: perms.to_string(),
            modified,
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.name.cmp(&b.name))
    });

    entries
}
