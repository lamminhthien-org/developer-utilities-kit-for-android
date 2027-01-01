use super::parser::has_am_error;
use super::*;

fn empty_req(mode: &str) -> IntentRequest {
    IntentRequest {
        mode: mode.to_string(),
        uri: None,
        action: None,
        component: None,
        package: None,
        categories: Vec::new(),
        extras: Vec::new(),
        flags: None,
        wait: false,
    }
}

#[test]
fn builds_deeplink_with_wait_and_quoting() {
    let mut req = empty_req("deeplink");
    req.uri = Some("https://example.com/item?id=42&ref=abc".to_string());
    req.package = Some("com.example.app".to_string());
    req.wait = true;

    let cmd = build_am_command(&req).unwrap();
    assert_eq!(
        cmd,
        "am start -W -a android.intent.action.VIEW -d 'https://example.com/item?id=42&ref=abc' -p com.example.app"
    );
}

#[test]
fn deeplink_requires_uri() {
    let req = empty_req("deeplink");
    assert!(build_am_command(&req).is_err());
}

#[test]
fn builds_activity_with_typed_extras_and_flags() {
    let mut req = empty_req("activity");
    req.component = Some("com.example.app/.MainActivity".to_string());
    req.action = Some("android.intent.action.MAIN".to_string());
    req.categories = vec!["android.intent.category.LAUNCHER".to_string()];
    req.flags = Some("0x10000000".to_string());
    req.wait = true;
    req.extras = vec![
        IntentExtra {
            key: "name".to_string(),
            kind: "string".to_string(),
            value: "hello world".to_string(),
        },
        IntentExtra {
            key: "debug".to_string(),
            kind: "bool".to_string(),
            value: "true".to_string(),
        },
        IntentExtra {
            key: "count".to_string(),
            kind: "int".to_string(),
            value: "7".to_string(),
        },
        IntentExtra {
            key: "id".to_string(),
            kind: "long".to_string(),
            value: "9999999999".to_string(),
        },
        IntentExtra {
            key: "ratio".to_string(),
            kind: "float".to_string(),
            value: "1.5".to_string(),
        },
    ];

    let cmd = build_am_command(&req).unwrap();
    assert_eq!(
        cmd,
        "am start -W -a android.intent.action.MAIN -n com.example.app/.MainActivity -c android.intent.category.LAUNCHER --es name 'hello world' --ez debug true --ei count 7 --el id 9999999999 --ef ratio 1.5 -f 0x10000000"
    );
}

#[test]
fn builds_broadcast_command() {
    let mut req = empty_req("broadcast");
    req.action = Some("com.example.CUSTOM_EVENT".to_string());
    req.package = Some("com.example.app".to_string());
    req.extras = vec![IntentExtra {
        key: "flag".to_string(),
        kind: "bool".to_string(),
        value: "false".to_string(),
    }];

    let cmd = build_am_command(&req).unwrap();
    assert_eq!(
        cmd,
        "am broadcast -a com.example.CUSTOM_EVENT -p com.example.app --ez flag false"
    );
}

#[test]
fn rejects_invalid_extra_values() {
    let mut req = empty_req("broadcast");
    req.action = Some("com.example.EVT".to_string());
    req.extras = vec![IntentExtra {
        key: "bad_int".to_string(),
        kind: "int".to_string(),
        value: "abc".to_string(),
    }];
    assert!(build_am_command(&req).is_err());

    req.extras = vec![IntentExtra {
        key: "bad_bool".to_string(),
        kind: "bool".to_string(),
        value: "maybe".to_string(),
    }];
    assert!(build_am_command(&req).is_err());
}

#[test]
fn shell_quote_escapes_single_quotes() {
    assert_eq!(shell_quote("simple"), "simple");
    assert_eq!(shell_quote("a'b;c"), "'a'\\''b;c'");
}

#[test]
fn parses_am_start_wait_output() {
    let sample = "\
Starting: Intent { act=android.intent.action.VIEW dat=myapp://home }
Status: ok
LaunchState: COLD
Activity: com.example.app/.HomeActivity
TotalTime: 412
WaitTime: 425
Complete";

    let (state, total, wait, act) = parse_am_start_output(sample);
    assert_eq!(state.as_deref(), Some("COLD"));
    assert_eq!(total, Some(412));
    assert_eq!(wait, Some(425));
    assert_eq!(act.as_deref(), Some("com.example.app/.HomeActivity"));
}

#[test]
fn detects_am_error_lines() {
    assert!(has_am_error(
        "Error: Activity not started, unable to resolve Intent",
        ""
    ));
    assert!(has_am_error(
        "Error type 3\nError: Activity class does not exist.",
        ""
    ));
    assert!(!has_am_error("Status: ok\nLaunchState: HOT", ""));
}

#[test]
fn parses_app_links_output() {
    let raw = "\
  com.example.app:
    ID: 12345678-abcd-ef01-2345-6789abcdef01
    Signatures: [AA:BB:CC]
    Domain verification state:
      example.com: verified
      beta.example.com: 1024
      legacy.example.com: none";

    let info = parse_app_links("com.example.app", raw);
    assert_eq!(info.package_name, "com.example.app");
    assert_eq!(info.verification_state.as_deref(), Some("partial"));
    assert_eq!(info.domains.len(), 3);
    assert_eq!(info.domains[0].domain, "example.com");
    assert_eq!(info.domains[0].status, "verified");
    assert_eq!(info.domains[1].status, "1024");
}

#[test]
fn parses_top_resumed_activity() {
    let raw_new = "\
  topResumedActivity=ActivityRecord{a1b2c3 u0 com.example.app/.MainActivity t123}";
    let info = parse_top_activity(raw_new);
    assert_eq!(info.package_name.as_deref(), Some("com.example.app"));
    assert_eq!(
        info.activity.as_deref(),
        Some("com.example.app/.MainActivity")
    );

    let raw_old = "\
    mResumedActivity: ActivityRecord{998877 u0 com.other.pkg/com.other.pkg.DetailActivity t5}";
    let info2 = parse_top_activity(raw_old);
    assert_eq!(info2.package_name.as_deref(), Some("com.other.pkg"));
    assert_eq!(
        info2.activity.as_deref(),
        Some("com.other.pkg/com.other.pkg.DetailActivity")
    );
}
