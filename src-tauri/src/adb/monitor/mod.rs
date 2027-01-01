mod parsers;

pub use parsers::{
    compute_cpu_percent, parse_app_meminfo, parse_cpu_stat, parse_meminfo, parse_pids,
    parse_size_to_mb, parse_top_cpu_summary, parse_top_processes,
};

use crate::adb::client::run_adb_shell;
use crate::models::{AppResourceMetric, AppState, DeviceMetrics, ProcessMetric};
use parsers::{round1, split_sections};
use std::time::{SystemTime, UNIX_EPOCH};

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
