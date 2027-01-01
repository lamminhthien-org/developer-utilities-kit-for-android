use crate::adb::client::run_adb;
use crate::models::NetworkThrottleStatus;

fn parse_first_u64(value: &str) -> Option<u64> {
    value
        .split_whitespace()
        .find_map(|tok| tok.replace(',', "").parse::<u64>().ok())
}

pub fn parse_emu_network_status(raw: &str) -> NetworkThrottleStatus {
    let mut download_bps = None;
    let mut upload_bps = None;
    let mut min_latency_ms = None;
    let mut max_latency_ms = None;

    for line in raw.lines() {
        let trimmed = line.trim();
        let lower = trimmed.to_ascii_lowercase();
        if let Some(rest) = lower.strip_prefix("download speed:") {
            download_bps = parse_first_u64(rest);
        } else if let Some(rest) = lower.strip_prefix("upload speed:") {
            upload_bps = parse_first_u64(rest);
        } else if let Some(rest) = lower.strip_prefix("minimum latency:") {
            min_latency_ms = parse_first_u64(rest);
        } else if let Some(rest) = lower.strip_prefix("maximum latency:") {
            max_latency_ms = parse_first_u64(rest);
        }
    }

    NetworkThrottleStatus {
        is_emulator: true,
        supported: true,
        download_bps,
        upload_bps,
        min_latency_ms,
        max_latency_ms,
        speed_preset: None,
        delay_preset: None,
        raw_output: raw.trim().to_string(),
    }
}

pub async fn get_network_throttle(
    adb_bin: &str,
    serial: &str,
) -> Result<NetworkThrottleStatus, String> {
    let is_emulator = serial.starts_with("emulator-");
    if !is_emulator {
        return Ok(NetworkThrottleStatus {
            is_emulator: false,
            supported: false,
            download_bps: None,
            upload_bps: None,
            min_latency_ms: None,
            max_latency_ms: None,
            speed_preset: None,
            delay_preset: None,
            raw_output: "Bandwidth/latency throttling via adb emu is only available on Android Emulators. Sudden Disconnect & Reconnect works on all devices.".to_string(),
        });
    }

    let res = run_adb(adb_bin, &["-s", serial, "emu", "network", "status"]).await?;
    if !res.success {
        return Err(if res.stderr.trim().is_empty() {
            res.message
        } else {
            res.stderr
        });
    }
    Ok(parse_emu_network_status(&res.stdout))
}

pub async fn set_network_throttle(
    adb_bin: &str,
    serial: &str,
    speed: Option<&str>,
    delay: Option<&str>,
) -> Result<NetworkThrottleStatus, String> {
    if !serial.starts_with("emulator-") {
        return Err(
            "Bandwidth/latency throttling via adb emu is only supported on Android Emulators. Use Sudden Disconnect & Reconnect for real devices."
                .to_string(),
        );
    }

    let speed_val = speed.map(str::trim).filter(|s| !s.is_empty());
    let delay_val = delay.map(str::trim).filter(|s| !s.is_empty());

    if let Some(s) = speed_val {
        let res = run_adb(adb_bin, &["-s", serial, "emu", "network", "speed", s]).await?;
        if !res.success || res.stdout.contains("KO:") {
            return Err(format!(
                "Failed to set network speed '{s}': {}",
                if res.stderr.trim().is_empty() {
                    res.stdout.trim()
                } else {
                    res.stderr.trim()
                }
            ));
        }
    }

    if let Some(d) = delay_val {
        let res = run_adb(adb_bin, &["-s", serial, "emu", "network", "delay", d]).await?;
        if !res.success || res.stdout.contains("KO:") {
            return Err(format!(
                "Failed to set network delay '{d}': {}",
                if res.stderr.trim().is_empty() {
                    res.stdout.trim()
                } else {
                    res.stderr.trim()
                }
            ));
        }
    }

    let mut status = get_network_throttle(adb_bin, serial).await?;
    status.speed_preset = speed_val.map(ToString::to_string);
    status.delay_preset = delay_val.map(ToString::to_string);
    Ok(status)
}

pub async fn reset_network_throttle(
    adb_bin: &str,
    serial: &str,
) -> Result<NetworkThrottleStatus, String> {
    set_network_throttle(adb_bin, serial, Some("full"), Some("none")).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_full_emu_network_status() {
        let raw = "\
Current network status:
  download speed:          0 bits/s (0.0 KB/s)
  upload speed:            0 bits/s (0.0 KB/s)
  minimum latency:  0 ms
  maximum latency:  0 ms
OK
";
        let status = parse_emu_network_status(raw);
        assert!(status.is_emulator);
        assert!(status.supported);
        assert_eq!(status.download_bps, Some(0));
        assert_eq!(status.upload_bps, Some(0));
        assert_eq!(status.min_latency_ms, Some(0));
        assert_eq!(status.max_latency_ms, Some(0));
    }

    #[test]
    fn parses_throttled_emu_network_status() {
        let raw = "\
Current network status:
  download speed:     240000 bits/s (30.0 KB/s)
  upload speed:       120000 bits/s (15.0 KB/s)
  minimum latency:  150 ms
  maximum latency:  550 ms
OK
";
        let status = parse_emu_network_status(raw);
        assert_eq!(status.download_bps, Some(240_000));
        assert_eq!(status.upload_bps, Some(120_000));
        assert_eq!(status.min_latency_ms, Some(150));
        assert_eq!(status.max_latency_ms, Some(550));
    }
}
