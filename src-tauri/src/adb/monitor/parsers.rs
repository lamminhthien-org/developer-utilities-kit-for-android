use crate::models::{CpuSample, ProcessMetric};

/// Parses `/proc/meminfo` returning (total_mb, available_mb, used_mb, swap_total_mb, swap_used_mb).
pub fn parse_meminfo(output: &str) -> (f64, f64, f64, f64, f64) {
    let mut mem_total_kb: f64 = 0.0;
    let mut mem_free_kb: f64 = 0.0;
    let mut mem_available_kb: Option<f64> = None;
    let mut buffers_kb: f64 = 0.0;
    let mut cached_kb: f64 = 0.0;
    let mut swap_total_kb: f64 = 0.0;
    let mut swap_free_kb: f64 = 0.0;

    for line in output.lines() {
        let mut parts = line.split_whitespace();
        let Some(key) = parts.next() else { continue };
        let Some(val_str) = parts.next() else { continue };
        let Ok(val) = val_str.parse::<f64>() else { continue };

        match key {
            "MemTotal:" => mem_total_kb = val,
            "MemFree:" => mem_free_kb = val,
            "MemAvailable:" => mem_available_kb = Some(val),
            "Buffers:" => buffers_kb = val,
            "Cached:" => cached_kb = val,
            "SwapTotal:" => swap_total_kb = val,
            "SwapFree:" => swap_free_kb = val,
            _ => {}
        }
    }

    let available_kb = mem_available_kb.unwrap_or(mem_free_kb + buffers_kb + cached_kb);
    let used_kb = (mem_total_kb - available_kb).max(0.0);
    let swap_used_kb = (swap_total_kb - swap_free_kb).max(0.0);

    (
        round1(mem_total_kb / 1024.0),
        round1(available_kb / 1024.0),
        round1(used_kb / 1024.0),
        round1(swap_total_kb / 1024.0),
        round1(swap_used_kb / 1024.0),
    )
}

/// Parses the aggregate `cpu` line from `/proc/stat`.
pub fn parse_cpu_stat(output: &str) -> Option<CpuSample> {
    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("cpu ") {
            let nums: Vec<u64> = rest
                .split_whitespace()
                .filter_map(|s| s.parse::<u64>().ok())
                .collect();
            if nums.len() >= 4 {
                let total: u64 = nums.iter().sum();
                let idle = nums[3].saturating_add(*nums.get(4).unwrap_or(&0));
                return Some(CpuSample { total, idle });
            }
        }
    }
    None
}

/// Computes CPU usage percent from two `/proc/stat` samples.
pub fn compute_cpu_percent(prev: Option<CpuSample>, curr: CpuSample) -> Option<f64> {
    let prev = prev?;
    let total_delta = curr.total.saturating_sub(prev.total);
    let idle_delta = curr.idle.saturating_sub(prev.idle);
    if total_delta == 0 {
        return None;
    }
    let busy = total_delta.saturating_sub(idle_delta) as f64;
    Some(round1(((busy / total_delta as f64) * 100.0).clamp(0.0, 100.0)))
}

/// Parses a human-readable memory size like `325M`, `5.1M`, `4096K`, `1.2G` into MB.
pub fn parse_size_to_mb(token: &str) -> f64 {
    let s = token.trim();
    if s.is_empty() {
        return 0.0;
    }
    let last = s.chars().last().unwrap_or(' ');
    let (num_part, mult) = match last {
        'K' | 'k' => (&s[..s.len() - 1], 1.0 / 1024.0),
        'M' | 'm' => (&s[..s.len() - 1], 1.0),
        'G' | 'g' => (&s[..s.len() - 1], 1024.0),
        'B' | 'b' => (&s[..s.len() - 1], 1.0 / (1024.0 * 1024.0)),
        _ => (s, 1.0 / 1024.0),
    };
    round1(num_part.parse::<f64>().unwrap_or(0.0) * mult)
}

/// Parses the fallback CPU percent from `top -b -n 1` summary line (`400%cpu 4%user ... 376%idle`).
pub fn parse_top_cpu_summary(output: &str) -> Option<f64> {
    for line in output.lines() {
        if line.contains("%cpu") && line.contains("%idle") {
            let mut total_cpu = 0.0_f64;
            let mut idle_cpu = 0.0_f64;
            for tok in line.split_whitespace() {
                if let Some(v) = tok.strip_suffix("%cpu") {
                    total_cpu = v.parse::<f64>().unwrap_or(0.0);
                } else if let Some(v) = tok.strip_suffix("%idle") {
                    idle_cpu = v.parse::<f64>().unwrap_or(0.0);
                }
            }
            if total_cpu > 0.0 {
                let pct = ((total_cpu - idle_cpu) / total_cpu) * 100.0;
                return Some(round1(pct.clamp(0.0, 100.0)));
            }
        }
    }
    None
}

/// Parses process lines from Android toybox `top -b -n 1`.
pub fn parse_top_processes(output: &str, max_items: usize) -> Vec<ProcessMetric> {
    let mut header_seen = false;
    let mut procs = Vec::new();

    for line in output.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if !header_seen {
            if trimmed.starts_with("PID ") || trimmed.contains("[%CPU]") {
                header_seen = true;
            }
            continue;
        }

        // Toybox format: PID USER PR NI VIRT RES SHR S %CPU %MEM TIME+ ARGS...
        let cols: Vec<&str> = trimmed.split_whitespace().collect();
        if cols.len() < 12 {
            continue;
        }
        let Ok(pid) = cols[0].parse::<u32>() else {
            continue;
        };
        let user = cols[1].to_string();
        let res_mb = parse_size_to_mb(cols[5]);
        let cpu_percent = round1(cols[8].parse::<f64>().unwrap_or(0.0));
        let mem_percent = round1(cols[9].parse::<f64>().unwrap_or(0.0));
        let name = cols[11..].join(" ");

        // Skip our own transient top / sh helper
        if name.starts_with("top -b") || name.starts_with("sh -c ") || name.starts_with("head -n") {
            continue;
        }

        procs.push(ProcessMetric {
            pid,
            user,
            cpu_percent,
            mem_percent,
            res_mb,
            name,
        });
    }

    procs.sort_by(|a, b| {
        b.cpu_percent
            .partial_cmp(&a.cpu_percent)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                b.res_mb
                    .partial_cmp(&a.res_mb)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });
    procs.truncate(max_items);
    procs
}

/// Parses `pidof <package>` output into a list of PIDs.
pub fn parse_pids(output: &str) -> Vec<u32> {
    output
        .split_whitespace()
        .filter_map(|t| t.parse::<u32>().ok())
        .collect()
}

/// Parses `dumpsys meminfo <package>` summary values (in MB).
pub fn parse_app_meminfo(output: &str) -> (f64, f64, Option<f64>, Option<f64>) {
    let mut pss_kb: f64 = 0.0;
    let mut rss_kb: f64 = 0.0;
    let mut java_heap_kb: Option<f64> = None;
    let mut native_heap_kb: Option<f64> = None;

    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("TOTAL PSS:") {
            if let Some(val) = rest.split_whitespace().next().and_then(|s| s.parse::<f64>().ok()) {
                pss_kb = val;
            }
            if let Some(rss_pos) = rest.find("TOTAL RSS:") {
                let after = &rest[rss_pos + "TOTAL RSS:".len()..];
                if let Some(val) = after.split_whitespace().next().and_then(|s| s.parse::<f64>().ok()) {
                    rss_kb = val;
                }
            }
        } else if trimmed.starts_with("TOTAL") && pss_kb == 0.0 {
            let cols: Vec<&str> = trimmed.split_whitespace().collect();
            if cols.len() >= 2 {
                if let Ok(val) = cols[1].parse::<f64>() {
                    pss_kb = val;
                }
            }
            if cols.len() >= 6 && rss_kb == 0.0 {
                if let Ok(val) = cols[5].parse::<f64>() {
                    rss_kb = val;
                }
            }
        } else if let Some(rest) = trimmed.strip_prefix("Java Heap:") {
            if java_heap_kb.is_none() {
                java_heap_kb = rest
                    .split_whitespace()
                    .next()
                    .and_then(|s| s.parse::<f64>().ok());
            }
        } else if let Some(rest) = trimmed.strip_prefix("Native Heap:") {
            if native_heap_kb.is_none() {
                native_heap_kb = rest
                    .split_whitespace()
                    .next()
                    .and_then(|s| s.parse::<f64>().ok());
            }
        }
    }

    (
        round1(pss_kb / 1024.0),
        round1(rss_kb / 1024.0),
        java_heap_kb.map(|v| round1(v / 1024.0)),
        native_heap_kb.map(|v| round1(v / 1024.0)),
    )
}

pub(super) fn round1(v: f64) -> f64 {
    let r = (v * 10.0).round() / 10.0;
    if r == 0.0 {
        0.0
    } else {
        r
    }
}

pub(super) fn split_sections(output: &str) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    let mut current = String::new();
    let mut buf = String::new();

    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(name) = trimmed.strip_prefix("<<<").and_then(|s| s.strip_suffix(">>>")) {
            if !current.is_empty() {
                map.insert(current.clone(), buf.clone());
            }
            current = name.to_string();
            buf.clear();
        } else {
            buf.push_str(line);
            buf.push('\n');
        }
    }
    if !current.is_empty() {
        map.insert(current, buf);
    }
    map
}
