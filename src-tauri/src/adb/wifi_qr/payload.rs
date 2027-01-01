use crate::models::{MdnsService, WifiQrPayload};
use qrcode::render::svg;
use qrcode::QrCode;
use rand::distributions::Uniform;
use rand::Rng;

const UPPER_ALNUM: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const ALNUM: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

fn random_from_charset(charset: &[u8], len: usize) -> String {
    let mut rng = rand::thread_rng();
    let dist = Uniform::from(0..charset.len());
    (0..len)
        .map(|_| charset[rng.sample(dist)] as char)
        .collect()
}

/// Generates a random Android Wireless Debugging QR payload and SVG rendering.
pub fn generate_wifi_qr() -> Result<WifiQrPayload, String> {
    let suffix = random_from_charset(UPPER_ALNUM, 6);
    let service_name = format!("ADB_WIFI_{suffix}");
    let password = random_from_charset(ALNUM, 10);
    let qr_string = format!("WIFI:T:ADB;S:{service_name};P:{password};;");

    let code = QrCode::new(qr_string.as_bytes())
        .map_err(|e| format!("Failed to encode QR code: {e}"))?;

    let qr_svg = code
        .render::<svg::Color>()
        .min_dimensions(240, 240)
        .dark_color(svg::Color("#0f172a"))
        .light_color(svg::Color("#ffffff"))
        .quiet_zone(true)
        .build();

    Ok(WifiQrPayload {
        service_name,
        password,
        qr_string,
        qr_svg,
    })
}

/// Parses output from `adb mdns services` into structured entries.
pub fn parse_mdns_services(output: &str) -> Vec<MdnsService> {
    output
        .lines()
        .filter_map(|line| {
            let trimmed = line.trim();
            if trimmed.is_empty()
                || trimmed
                    .to_ascii_lowercase()
                    .starts_with("list of discovered")
            {
                return None;
            }
            let parts: Vec<&str> = trimmed.split_whitespace().collect();
            if parts.len() < 3 {
                return None;
            }
            let service_type = parts[1];
            let address = parts[2];
            if !service_type.starts_with('_') || !address.contains(':') {
                return None;
            }
            Some(MdnsService {
                name: parts[0].to_string(),
                service_type: service_type.to_string(),
                address: address.to_string(),
            })
        })
        .collect()
}

pub(super) fn extract_host(address: &str) -> Option<&str> {
    address.rsplit_once(':').map(|(host, _)| host)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_wifi_qr_format_and_svg() {
        let payload = generate_wifi_qr().expect("QR generation should succeed");

        assert!(payload.service_name.starts_with("ADB_WIFI_"));
        assert_eq!(payload.service_name.len(), "ADB_WIFI_".len() + 6);
        assert_eq!(payload.password.len(), 10);
        assert!(payload.password.chars().all(|c| c.is_ascii_alphanumeric()));

        let expected = format!(
            "WIFI:T:ADB;S:{};P:{};;",
            payload.service_name, payload.password
        );
        assert_eq!(payload.qr_string, expected);
        assert!(payload.qr_svg.contains("<svg"));
        assert!(payload.qr_svg.contains("</svg>"));
    }

    #[test]
    fn test_parse_mdns_services() {
        let sample = "\
List of discovered mdns services
ADB_WIFI_ABC123\t_adb-tls-pairing._tcp.\t192.168.1.42:37123
adb-R5CN123456-xyz   _adb-tls-connect._tcp   192.168.1.42:40111

not-a-service-line
bad_entry missing_port
";
        let services = parse_mdns_services(sample);
        assert_eq!(services.len(), 2);

        assert_eq!(services[0].name, "ADB_WIFI_ABC123");
        assert_eq!(services[0].service_type, "_adb-tls-pairing._tcp.");
        assert_eq!(services[0].address, "192.168.1.42:37123");

        assert_eq!(services[1].name, "adb-R5CN123456-xyz");
        assert_eq!(services[1].service_type, "_adb-tls-connect._tcp");
        assert_eq!(services[1].address, "192.168.1.42:40111");
    }

    #[test]
    fn test_extract_host() {
        assert_eq!(extract_host("192.168.1.42:37123"), Some("192.168.1.42"));
        assert_eq!(extract_host("[::1]:5555"), Some("[::1]"));
        assert_eq!(extract_host("invalid"), None);
    }
}
