use crate::models::CutoutOverlay;

pub const CUTOUT_PREFIX: &str = "com.android.internal.display.cutout.emulation.";

pub fn cutout_label_from_package(pkg: &str) -> String {
    let suffix = pkg.strip_prefix(CUTOUT_PREFIX).unwrap_or(pkg);
    match suffix {
        "hole" => "Punch Hole".to_string(),
        "tall" => "Tall Notch".to_string(),
        "double" => "Double Cutout".to_string(),
        "corner" => "Corner Cutout".to_string(),
        "waterfall" => "Waterfall Edge".to_string(),
        "noCutout" | "nocutout" => "No Cutout".to_string(),
        "avoidAppsInCutout" => "Avoid Apps in Cutout".to_string(),
        other => other.replace('_', " "),
    }
}

/// Parses `cmd overlay list` output and returns all display cutout emulation overlays.
pub fn parse_cutout_overlays(output: &str) -> Vec<CutoutOverlay> {
    let mut overlays = Vec::new();
    for raw_line in output.lines() {
        let line = raw_line.trim();
        if !line.contains(CUTOUT_PREFIX) {
            continue;
        }
        let (enabled, rest) = if let Some(r) = line.strip_prefix("[x]") {
            (true, r.trim())
        } else if let Some(r) = line.strip_prefix("[X]") {
            (true, r.trim())
        } else if let Some(r) = line.strip_prefix("[ ]") {
            (false, r.trim())
        } else if let Some(r) = line.strip_prefix("---") {
            (false, r.trim())
        } else {
            (false, line)
        };

        let pkg = rest.split_whitespace().next().unwrap_or("");
        if pkg.starts_with(CUTOUT_PREFIX) {
            // Avoid duplicates if the command outputs both android and global lists
            if !overlays.iter().any(|o: &CutoutOverlay| o.package_name == pkg) {
                overlays.push(CutoutOverlay {
                    package_name: pkg.to_string(),
                    enabled,
                    label: cutout_label_from_package(pkg),
                });
            }
        }
    }
    overlays
}

pub fn parse_size_pair(size: &str) -> Option<(i32, i32)> {
    let mut parts = size.trim().split(|c| c == 'x' || c == 'X');
    let w = parts.next()?.trim().parse::<i32>().ok()?;
    let h = parts.next()?.trim().parse::<i32>().ok()?;
    if w > 0 && h > 0 {
        Some((w, h))
    } else {
        None
    }
}

pub fn compute_density_bucket(density: i32) -> String {
    if density <= 120 {
        "ldpi".to_string()
    } else if density <= 160 {
        "mdpi".to_string()
    } else if density <= 240 {
        "hdpi".to_string()
    } else if density <= 320 {
        "xhdpi".to_string()
    } else if density <= 480 {
        "xxhdpi".to_string()
    } else {
        "xxxhdpi".to_string()
    }
}

pub fn compute_dp_metrics(width: i32, height: i32, density: i32) -> (String, String, i32) {
    let bucket = compute_density_bucket(density);
    let scale = density as f64 / 160.0;
    let w_dp = (width as f64 / scale).round() as i32;
    let h_dp = (height as f64 / scale).round() as i32;
    let sw_dp = w_dp.min(h_dp);
    (bucket, format!("{w_dp}×{h_dp} dp"), sw_dp)
}

pub(super) fn validate_overlay_package(pkg: &str) -> Result<(), String> {
    let trimmed = pkg.trim();
    if trimmed.is_empty() {
        return Err("Overlay package name cannot be empty".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_')
    {
        return Err(format!("Invalid overlay package name: {trimmed}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_cutout_overlays() {
        let sample = "\
android
[ ] com.android.internal.display.cutout.emulation.corner
[ ] com.android.internal.display.cutout.emulation.double
[x] com.android.internal.display.cutout.emulation.hole
[ ] com.android.internal.display.cutout.emulation.tall
[ ] com.android.internal.display.cutout.emulation.waterfall
[ ] com.android.theme.icon.roundedrect
";
        let parsed = parse_cutout_overlays(sample);
        assert_eq!(parsed.len(), 5);
        assert!(!parsed[0].enabled);
        assert_eq!(parsed[0].label, "Corner Cutout");
        assert!(parsed[2].enabled);
        assert_eq!(parsed[2].label, "Punch Hole");
        assert_eq!(parsed[2].package_name, "com.android.internal.display.cutout.emulation.hole");
    }

    #[test]
    fn test_compute_dp_metrics() {
        let (bucket, vp, sw) = compute_dp_metrics(1080, 2400, 420);
        assert_eq!(bucket, "xxhdpi");
        assert_eq!(vp, "411×914 dp");
        assert_eq!(sw, 411);

        let (bucket2, vp2, sw2) = compute_dp_metrics(1440, 3120, 560);
        assert_eq!(bucket2, "xxxhdpi");
        assert_eq!(vp2, "411×891 dp");
        assert_eq!(sw2, 411);

        let (bucket3, vp3, sw3) = compute_dp_metrics(720, 1600, 300);
        assert_eq!(bucket3, "xhdpi");
        assert_eq!(vp3, "384×853 dp");
        assert_eq!(sw3, 384);
    }

    #[test]
    fn test_parse_size_pair() {
        assert_eq!(parse_size_pair("1080x2340"), Some((1080, 2340)));
        assert_eq!(parse_size_pair(" 720 X 1600 "), Some((720, 1600)));
        assert_eq!(parse_size_pair("invalid"), None);
    }

    #[test]
    fn test_validate_overlay_package() {
        assert!(validate_overlay_package("com.android.internal.display.cutout.emulation.hole").is_ok());
        assert!(validate_overlay_package("bad; rm -rf /").is_err());
        assert!(validate_overlay_package("").is_err());
    }
}
