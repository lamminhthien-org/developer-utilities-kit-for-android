use crate::adb::client::run_adb_shell;
use crate::models::{AppResourceMetric, AppState, CpuSample, DeviceMetrics, ProcessMetric};
use std::time::{SystemTime, UNIX_EPOCH};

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

fn round1(v: f64) -> f64 {
    let r = (v * 10.0).round() / 10.0;
    if r == 0.0 {
        0.0
    } else {
        r
    }
}

fn split_sections(output: &str) -> std::collections::HashMap<String, String> {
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

fn sanitize_package_name(pkg: &str) -> Result<String, String> {
    let trimmed = pkg.trim();
    if trimmed.is_empty() {
        return Err("Package name cannot be empty".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == ':')
    {
        return Err("Invalid package name characters".to_string());
    }
    Ok(trimmed.to_string())
}

pub async fn get_app_pids(
    adb_bin: &str,
    serial: &str,
    package_name: &str,
) -> Result<Vec<u32>, String> {
    let pkg = sanitize_package_name(package_name)?;
    let cmd = format!("pidof {pkg}");
    let res = run_adb_shell(adb_bin, serial, &cmd).await?;
    Ok(parse_pids(&res.stdout))
}

pub async fn get_device_metrics(
    state: &AppState,
    adb_bin: &str,
    serial: &str,
    package_name: Option<&str>,
) -> Result<DeviceMetrics, String> {
    let pkg_opt = match package_name.map(str::trim).filter(|s| !s.is_empty()) {
        Some(p) => Some(sanitize_package_name(p)?),
        None => None,
    };

    let mut script = String::from(
        "echo '<<<MEM>>>'; head -n 12 /proc/meminfo; \
         echo '<<<CPU>>>'; head -n 1 /proc/stat; \
         echo '<<<CORES>>>'; grep -c '^processor' /proc/cpuinfo; \
         echo '<<<LOAD>>>'; cat /proc/loadavg; \
         echo '<<<TOP>>>'; top -b -n 1 | head -n 45",
    );

    if let Some(pkg) = &pkg_opt {
        script.push_str(&format!(
            "; echo '<<<PIDOF>>>'; pidof {pkg}; \
             echo '<<<APPMEM>>>'; dumpsys meminfo {pkg} | grep -E 'TOTAL|Java Heap|Native Heap' | head -n 10"
        ));
    }

    let res = run_adb_shell(adb_bin, serial, &script).await?;
    if !res.success && res.stdout.trim().is_empty() {
        return Err(if res.stderr.trim().is_empty() {
            res.message
        } else {
            res.stderr
        });
    }

    let sections = split_sections(&res.stdout);
    let mem_text = sections.get("MEM").map(String::as_str).unwrap_or("");
    let cpu_text = sections.get("CPU").map(String::as_str).unwrap_or("");
    let cores_text = sections.get("CORES").map(String::as_str).unwrap_or("1");
    let load_text = sections.get("LOAD").map(String::as_str).unwrap_or("");
    let top_text = sections.get("TOP").map(String::as_str).unwrap_or("");

    let (ram_total_mb, ram_available_mb, ram_used_mb, swap_total_mb, swap_used_mb) =
        parse_meminfo(mem_text);
    let ram_percent = if ram_total_mb > 0.0 {
        round1(((ram_used_mb / ram_total_mb) * 100.0).clamp(0.0, 100.0))
    } else {
        0.0
    };

    let cpu_cores = cores_text.trim().parse::<u32>().unwrap_or(1).max(1);
    let curr_sample = parse_cpu_stat(cpu_text);
    let delta_cpu = if let Some(curr) = curr_sample {
        let mut guard = state.prev_cpu_samples.lock().await;
        let prev = guard.insert(serial.to_string(), curr);
        compute_cpu_percent(prev, curr)
    } else {
        None
    };
    let cpu_percent = delta_cpu
        .or_else(|| parse_top_cpu_summary(top_text))
        .unwrap_or(0.0);

    let load_avg = {
        let parts: Vec<&str> = load_text.split_whitespace().take(3).collect();
        if parts.is_empty() {
            None
        } else {
            Some(parts.join(" "))
        }
    };

    let all_top_procs = parse_top_processes(top_text, 40);
    let top_processes: Vec<ProcessMetric> = all_top_procs.iter().take(15).cloned().collect();

    let app_metric = pkg_opt.map(|pkg| {
        let pids = sections
            .get("PIDOF")
            .map(|s| parse_pids(s))
            .unwrap_or_default();
        let app_mem_text = sections.get("APPMEM").map(String::as_str).unwrap_or("");
        let (pss_mb, rss_mb, java_heap_mb, native_heap_mb) = parse_app_meminfo(app_mem_text);

        let cpu_sum: f64 = all_top_procs
            .iter()
            .filter(|p| pids.contains(&p.pid) || p.name == pkg || p.name.starts_with(&format!("{pkg}:")))
            .map(|p| p.cpu_percent)
            .sum();

        let running = !pids.is_empty() || pss_mb > 0.0 || rss_mb > 0.0;

        AppResourceMetric {
            package_name: pkg,
            pids,
            running,
            cpu_percent: round1((cpu_sum / cpu_cores as f64).min(100.0)),
            pss_mb,
            rss_mb,
            java_heap_mb,
            native_heap_mb,
        }
    });

    let timestamp_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    Ok(DeviceMetrics {
        serial: serial.to_string(),
        timestamp_ms,
        cpu_percent,
        cpu_cores,
        load_avg,
        ram_total_mb,
        ram_used_mb,
        ram_available_mb,
        ram_percent,
        swap_total_mb,
        swap_used_mb,
        top_processes,
        app_metric,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_meminfo() {
        let input = "\
MemTotal:        4009600 kB
MemFree:          524472 kB
MemAvailable:    1439940 kB
Buffers:           25124 kB
Cached:          1139040 kB
SwapTotal:       3007196 kB
SwapFree:        2014888 kB
";
        let (total, avail, used, swap_total, swap_used) = parse_meminfo(input);
        assert_eq!(total, 3915.6);
        assert_eq!(avail, 1406.2);
        assert_eq!(used, 2509.4);
        assert_eq!(swap_total, 2936.7);
        assert_eq!(swap_used, 969.1);
    }

    #[test]
    fn test_cpu_stat_and_delta() {
        let s1 = parse_cpu_stat("cpu  1000 0 500 8500 0 0 0 0 0 0").unwrap();
        let s2 = parse_cpu_stat("cpu  1200 0 600 8700 0 0 0 0 0 0").unwrap();
        assert_eq!(compute_cpu_percent(Some(s1), s2), Some(60.0));
        assert_eq!(compute_cpu_percent(None, s2), None);
    }

    #[test]
    fn test_parse_top_processes_and_summary() {
        let top = "\
Tasks: 317 total,   1 running, 316 sleeping
400%cpu   20%user   0%nice  20%sys 360%idle   0%iow   0%irq   0%sirq   0%host
  PID USER         PR  NI VIRT  RES  SHR S[%CPU] %MEM     TIME+ ARGS
  651 system       18  -2  22G 325M 207M S  8.0   8.2   0:39.57 system_server
 1234 u0_a158      20   0  18G 136M 111M S 16.0   3.4   0:00.76 com.example.demo
 7141 shell        20   0  10G 5.1M 4.4M R  4.0   0.1   0:00.00 top -b -n 1
";
        assert_eq!(parse_top_cpu_summary(top), Some(10.0));
        let procs = parse_top_processes(top, 10);
        assert_eq!(procs.len(), 2);
        assert_eq!(procs[0].name, "com.example.demo");
        assert_eq!(procs[0].cpu_percent, 16.0);
        assert_eq!(procs[0].res_mb, 136.0);
    }

    #[test]
    fn test_parse_app_meminfo() {
        let input = "\
  Native Heap    14725    13684     1032    12105    15716
        TOTAL   100318    53932    25316    14898   215864
           Java Heap:    38628                          59240
         Native Heap:    13684                          15716
           TOTAL PSS:   100318            TOTAL RSS:   215864       TOTAL SWAP PSS:    14898
";
        let (pss, rss, java_heap, native_heap) = parse_app_meminfo(input);
        assert_eq!(pss, 98.0);
        assert_eq!(rss, 210.8);
        assert_eq!(java_heap, Some(37.7));
        assert_eq!(native_heap, Some(13.4));
    }

    #[test]
    fn test_parse_size_to_mb() {
        assert_eq!(parse_size_to_mb("512K"), 0.5);
        assert_eq!(parse_size_to_mb("128M"), 128.0);
        assert_eq!(parse_size_to_mb("1.5G"), 1536.0);
    }
}
