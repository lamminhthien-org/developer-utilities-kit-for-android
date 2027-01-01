use super::lifecycle::build_launch_args;
use super::*;
use std::path::PathBuf;

#[test]
fn test_validate_avd_name() {
    assert!(validate_avd_name("Pixel_8_API_35").is_ok());
    assert!(validate_avd_name("test-device.v2").is_ok());
    assert!(validate_avd_name("").is_err());
    assert!(validate_avd_name("   ").is_err());
    assert!(validate_avd_name(".").is_err());
    assert!(validate_avd_name("..").is_err());
    assert!(validate_avd_name("bad name").is_err());
    assert!(validate_avd_name("../escape").is_err());
    assert!(validate_avd_name("a/b").is_err());
}

#[test]
fn test_parse_avd_config() {
    let content = "\
AvdId=Pixel_8_API_35
avd.ini.displayname=Pixel 8 API 35
target=android-35
hw.device.name=pixel_8
hw.ramSize=4096
# comment line
";
    let info = parse_avd_config(
        "Pixel_8_API_35",
        PathBuf::from("/tmp/Pixel_8.avd"),
        content,
    );
    assert_eq!(info.name, "Pixel_8_API_35");
    assert_eq!(info.display_name.as_deref(), Some("Pixel 8 API 35"));
    assert_eq!(info.target.as_deref(), Some("android-35"));
    assert_eq!(info.device_name.as_deref(), Some("pixel_8"));
    assert_eq!(info.ram_mb, Some(4096));
    assert_eq!(info.disk_size_bytes, None);
    assert_eq!(info.path, "/tmp/Pixel_8.avd");
}

#[test]
fn test_parse_avd_config_ram_suffix() {
    let content = "hw.ramSize=2048M\n";
    let info = parse_avd_config("Small", PathBuf::from("/tmp/Small.avd"), content);
    assert_eq!(info.ram_mb, Some(2048));
    assert_eq!(info.display_name, None);
}

#[test]
fn test_build_launch_args() {
    assert_eq!(
        build_launch_args("Medium_Phone", false, false),
        vec!["-avd", "Medium_Phone"]
    );
    assert_eq!(
        build_launch_args("Medium_Phone", false, true),
        vec!["-avd", "Medium_Phone", "-no-snapshot-load"]
    );
    assert_eq!(
        build_launch_args("Medium_Phone", true, false),
        vec!["-avd", "Medium_Phone", "-wipe-data"]
    );
    assert_eq!(
        build_launch_args("Medium_Phone", true, true),
        vec!["-avd", "Medium_Phone", "-no-snapshot-load", "-wipe-data"]
    );
}
