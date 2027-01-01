use super::{AppExitReason, GfxFrameBucket, GfxInfoSummary};

/// Extracts the value for `key=` from a dumpsys exit-info line, stopping at the next known key.
fn extract_kv_value(line: &str, key: &str, stop_keys: &[&str]) -> Option<String> {
    let needle = format!("{key}=");
    let start_pos = line
        .match_indices(&needle)
        .find(|(idx, _)| {
            *idx == 0
                || line[..*idx]
                    .chars()
                    .last()
                    .map(|c| c.is_whitespace())
                    .unwrap_or(false)
        })
        .map(|(idx, _)| idx + needle.len())?;

    let rest = &line[start_pos..];
    let mut end_pos = rest.len();

    for stop in stop_keys {
        let stop_needle = format!(" {stop}=");
        if let Some(pos) = rest.find(&stop_needle) {
            if pos < end_pos {
                end_pos = pos;
            }
        }
    }

    let val = rest[..end_pos].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}

/// Normalizes values like `"10 (USER REQUESTED)"` -> `"USER REQUESTED"`, preserving inner parens
/// like `"4 (APP CRASH(EXCEPTION))"` -> `"APP CRASH(EXCEPTION)"`.
fn extract_label_or_raw(value: &str) -> String {
    let trimmed = value.trim();
    if let (Some(open), Some(close)) = (trimmed.find('('), trimmed.rfind(')')) {
        if close > open {
            let inner = trimmed[open + 1..close].trim();
            if !inner.is_empty() {
                return inner.to_string();
            }
        }
    }
    trimmed.to_string()
}

pub fn parse_exit_info(output: &str) -> Vec<AppExitReason> {
    let mut blocks: Vec<Vec<&str>> = Vec::new();
    let mut current: Option<Vec<&str>> = None;

    for line in output.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("ApplicationExitInfo #") {
            if let Some(block) = current.take() {
                blocks.push(block);
            }
            current = Some(vec![trimmed]);
        } else if let Some(ref mut block) = current {
            if trimmed.is_empty() || trimmed.starts_with("Historical Process Exit for ") {
                if !block.is_empty() {
                    blocks.push(std::mem::take(block));
                }
                current = None;
            } else {
                block.push(trimmed);
            }
        }
    }
    if let Some(block) = current {
        if !block.is_empty() {
            blocks.push(block);
        }
    }

    const ALL_KEYS: &[&str] = &[
        "timestamp",
        "pid",
        "realUid",
        "packageUid",
        "definingUid",
        "user",
        "process",
        "reason",
        "subreason",
        "status",
        "importance",
        "pss",
        "rss",
        "description",
        "state",
        "trace",
    ];

    blocks
        .into_iter()
        .filter_map(|lines| {
            let mut pid = None;
            let mut process = String::new();
            let mut timestamp = String::new();
            let mut reason = String::new();
            let mut subreason = None;
            let mut status = None;
            let mut importance = None;
            let mut pss = None;
            let mut rss = None;
            let mut description = None;

            for line in &lines {
                if timestamp.is_empty() {
                    if let Some(v) = extract_kv_value(line, "timestamp", ALL_KEYS) {
                        timestamp = v;
                    }
                }
                if pid.is_none() {
                    if let Some(v) = extract_kv_value(line, "pid", ALL_KEYS) {
                        pid = v.parse::<i32>().ok();
                    }
                }
                if process.is_empty() {
                    if let Some(v) = extract_kv_value(line, "process", ALL_KEYS) {
                        process = v;
                    }
                }
                if reason.is_empty() {
                    if let Some(v) = extract_kv_value(line, "reason", ALL_KEYS) {
                        reason = extract_label_or_raw(&v);
                    }
                }
                if subreason.is_none() {
                    if let Some(v) = extract_kv_value(line, "subreason", ALL_KEYS) {
                        subreason = Some(extract_label_or_raw(&v));
                    }
                }
                if status.is_none() {
                    if let Some(v) = extract_kv_value(line, "status", ALL_KEYS) {
                        status = v.parse::<i32>().ok();
                    }
                }
                if importance.is_none() {
                    if let Some(v) = extract_kv_value(line, "importance", ALL_KEYS) {
                        importance = Some(v);
                    }
                }
                if pss.is_none() {
                    if let Some(v) = extract_kv_value(line, "pss", ALL_KEYS) {
                        pss = Some(v);
                    }
                }
                if rss.is_none() {
                    if let Some(v) = extract_kv_value(line, "rss", ALL_KEYS) {
                        rss = Some(v);
                    }
                }
                if description.is_none() {
                    if let Some(v) = extract_kv_value(line, "description", ALL_KEYS) {
                        if v != "null" {
                            description = Some(v);
                        }
                    }
                }
            }

            if process.is_empty() && reason.is_empty() && timestamp.is_empty() {
                return None;
            }

            Some(AppExitReason {
                pid,
                process,
                timestamp,
                reason: if reason.is_empty() {
                    "UNKNOWN".to_string()
                } else {
                    reason
                },
                subreason,
                status,
                importance,
                pss,
                rss,
                description,
                raw: lines.join("\n"),
            })
        })
        .collect()
}

fn parse_ms_value(text: &str) -> Option<f64> {
    let cleaned = text.trim().trim_end_matches("ms").trim();
    cleaned.parse::<f64>().ok()
}

pub fn parse_gfx_info(package_name: &str, output: &str) -> GfxInfoSummary {
    let mut total_frames: u64 = 0;
    let mut janky_frames: u64 = 0;
    let mut janky_percent: Option<f64> = None;
    let mut p50_ms: Option<f64> = None;
    let mut p90_ms: Option<f64> = None;
    let mut p95_ms: Option<f64> = None;
    let mut p99_ms: Option<f64> = None;
    let mut histogram: Vec<GfxFrameBucket> = Vec::new();
    let mut summary_lines: Vec<&str> = Vec::new();

    for line in output.lines() {
        let trimmed = line.trim();

        if let Some(rest) = trimmed.strip_prefix("Total frames rendered:") {
            summary_lines.push(trimmed);
            if let Ok(n) = rest.trim().parse::<u64>() {
                total_frames = n;
            }
        } else if let Some(rest) = trimmed.strip_prefix("Janky frames:") {
            summary_lines.push(trimmed);
            let rest = rest.trim();
            let mut parts = rest.split_whitespace();
            if let Some(count_str) = parts.next() {
                if let Ok(n) = count_str.parse::<u64>() {
                    janky_frames = n;
                }
            }
            if let (Some(open), Some(close)) = (rest.find('('), rest.find(')')) {
                if close > open {
                    let pct = rest[open + 1..close].trim().trim_end_matches('%').trim();
                    if let Ok(p) = pct.parse::<f64>() {
                        janky_percent = Some(p);
                    }
                }
            }
        } else if let Some(rest) = trimmed.strip_prefix("50th percentile:") {
            summary_lines.push(trimmed);
            p50_ms = parse_ms_value(rest);
        } else if let Some(rest) = trimmed.strip_prefix("90th percentile:") {
            summary_lines.push(trimmed);
            p90_ms = parse_ms_value(rest);
        } else if let Some(rest) = trimmed.strip_prefix("95th percentile:") {
            summary_lines.push(trimmed);
            p95_ms = parse_ms_value(rest);
        } else if let Some(rest) = trimmed.strip_prefix("99th percentile:") {
            summary_lines.push(trimmed);
            p99_ms = parse_ms_value(rest);
        } else if let Some(rest) = trimmed.strip_prefix("HISTOGRAM:") {
            summary_lines.push(trimmed);
            for token in rest.split_whitespace() {
                if let Some((range, count_str)) = token.split_once('=') {
                    if let Ok(count) = count_str.parse::<u64>() {
                        if count > 0 {
                            histogram.push(GfxFrameBucket {
                                range_ms: range.to_string(),
                                count,
                            });
                        }
                    }
                }
            }
        } else if trimmed.starts_with("Number Missed Vsync:")
            || trimmed.starts_with("Number High input latency:")
            || trimmed.starts_with("Number Slow UI thread:")
            || trimmed.starts_with("Number Slow bitmap uploads:")
            || trimmed.starts_with("Number Slow issue draw commands:")
            || trimmed.starts_with("Number Frame deadline missed:")
        {
            summary_lines.push(trimmed);
        }
    }

    let computed_janky_percent = match janky_percent {
        Some(p) => p,
        None if total_frames > 0 => {
            ((janky_frames as f64 / total_frames as f64) * 10000.0).round() / 100.0
        }
        None => 0.0,
    };

    GfxInfoSummary {
        package_name: package_name.to_string(),
        total_frames,
        janky_frames,
        janky_percent: computed_janky_percent,
        p50_ms,
        p90_ms,
        p95_ms,
        p99_ms,
        histogram,
        raw_summary: if summary_lines.is_empty() {
            output.trim().to_string()
        } else {
            summary_lines.join("\n")
        },
    }
}
