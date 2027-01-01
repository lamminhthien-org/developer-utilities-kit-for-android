use super::path::is_not_debuggable_message;
use super::*;

#[test]
fn test_validate_package_name() {
    assert_eq!(
        validate_package_name("com.example.app").unwrap(),
        "com.example.app"
    );
    assert_eq!(
        validate_package_name(" com.my_app.v2 ").unwrap(),
        "com.my_app.v2"
    );
    assert!(validate_package_name("").is_err());
    assert!(validate_package_name("   ").is_err());
    assert!(validate_package_name("com.example.app; rm -rf /").is_err());
    assert!(validate_package_name("com.example/bad").is_err());
}

#[test]
fn test_shell_quote() {
    assert_eq!(shell_quote("/sdcard/Download"), "'/sdcard/Download'");
    assert_eq!(
        shell_quote("/sdcard/my file's.txt"),
        "'/sdcard/my file'\\''s.txt'"
    );
}

#[test]
fn test_normalize_path_device_storage() {
    assert_eq!(normalize_path("", false), "/");
    assert_eq!(normalize_path("/", false), "/");
    assert_eq!(normalize_path("///sdcard//Download/", false), "/sdcard/Download");
    assert_eq!(normalize_path("sdcard/DCIM", false), "/sdcard/DCIM");
}

#[test]
fn test_normalize_path_sandbox() {
    assert_eq!(normalize_path("", true), ".");
    assert_eq!(normalize_path(".", true), ".");
    assert_eq!(normalize_path("./", true), ".");
    assert_eq!(normalize_path("./shared_prefs/", true), "shared_prefs");
    assert_eq!(normalize_path("databases//app.db", true), "databases/app.db");
    assert_eq!(
        normalize_path("/data/data/com.foo/files/", true),
        "/data/data/com.foo/files"
    );
}

#[test]
fn test_validate_delete_path() {
    assert!(validate_delete_path("", false).is_err());
    assert!(validate_delete_path("/", false).is_err());
    assert!(validate_delete_path("///", false).is_err());
    assert!(validate_delete_path(".", true).is_err());
    assert!(validate_delete_path("./", true).is_err());
    assert!(validate_delete_path("..", true).is_err());
    assert_eq!(
        validate_delete_path("/sdcard/Download/test.txt", false).unwrap(),
        "/sdcard/Download/test.txt"
    );
    assert_eq!(
        validate_delete_path("shared_prefs/old.xml", true).unwrap(),
        "shared_prefs/old.xml"
    );
}

#[test]
fn test_parse_ls_la_toybox_sorting_and_symlinks() {
    let output = "\
total 32
drwxrwx--x 2 u0_a123 u0_a123 4096 2026-01-15 10:23 .
drwxrwx--x 5 u0_a123 u0_a123 4096 2026-01-15 10:20 ..
-rw-rw---- 1 u0_a123 u0_a123 1234 2026-01-15 10:23 z_file.xml
drwxrwx--x 2 u0_a123 u0_a123 4096 2026-01-15 10:21 databases
-rw-rw---- 1 u0_a123 u0_a123  512 2026-01-15 10:22 alpha notes.txt
lrwxrwxrwx 1 root    root      11 2026-01-15 10:20 link_dir -> /storage/self/primary
";
    let entries = parse_ls_la_output(output, ".", true);
    assert_eq!(entries.len(), 4);

    // Directories first
    assert_eq!(entries[0].name, "databases");
    assert!(entries[0].is_dir);
    assert!(!entries[0].is_symlink);
    assert_eq!(entries[0].path, "databases");
    assert_eq!(entries[0].size_bytes, None);

    // Files & symlinks alphabetically
    assert_eq!(entries[1].name, "alpha notes.txt");
    assert!(!entries[1].is_dir);
    assert_eq!(entries[1].size_bytes, Some(512));
    assert_eq!(entries[1].modified, "2026-01-15 10:22");
    assert_eq!(entries[1].path, "alpha notes.txt");

    assert_eq!(entries[2].name, "link_dir");
    assert!(entries[2].is_symlink);
    assert_eq!(entries[2].path, "link_dir");

    assert_eq!(entries[3].name, "z_file.xml");
    assert_eq!(entries[3].size_bytes, Some(1234));
}

#[test]
fn test_parse_ls_la_classic_month_format() {
    let output = "\
total 8
-rw-r--r-- 1 shell shell 2048 Jan 15 10:23 report.json
drwxr-xr-x 2 shell shell 4096 Feb  3 2025 logs
";
    let entries = parse_ls_la_output(output, "/sdcard/Download", false);
    assert_eq!(entries.len(), 2);
    assert_eq!(entries[0].name, "logs");
    assert!(entries[0].is_dir);
    assert_eq!(entries[0].path, "/sdcard/Download/logs");
    assert_eq!(entries[0].modified, "Feb 3 2025");

    assert_eq!(entries[1].name, "report.json");
    assert_eq!(entries[1].size_bytes, Some(2048));
    assert_eq!(entries[1].path, "/sdcard/Download/report.json");
    assert_eq!(entries[1].modified, "Jan 15 10:23");
}

#[test]
fn test_is_not_debuggable_message() {
    assert!(is_not_debuggable_message(
        "run-as: package not debuggable: com.example.prod"
    ));
    assert!(is_not_debuggable_message("Package is not debuggable"));
    assert!(!is_not_debuggable_message(
        "ls: shared_prefs: No such file or directory"
    ));
}
