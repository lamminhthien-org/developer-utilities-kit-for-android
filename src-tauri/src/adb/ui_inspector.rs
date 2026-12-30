use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};
use serde::{Deserialize, Serialize};

use crate::adb::client::{run_adb, run_adb_bytes, run_adb_shell};
use crate::models::CommandResult;

/// SYSPROPS_TRANSACTION tells ActivityManager to reload `debug.*` system properties immediately.
const SYSPROPS_TRANSACTION: &str = "service call activity 1599295570";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiBounds {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub width: i32,
    pub height: i32,
    pub center_x: i32,
    pub center_y: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiNode {
    pub id: String,
    pub index: usize,
    pub text: String,
    pub resource_id: String,
    pub class_name: String,
    pub package_name: String,
    pub content_desc: String,
    pub bounds_raw: String,
    pub bounds: Option<UiBounds>,
    pub clickable: bool,
    pub enabled: bool,
    pub focusable: bool,
    pub focused: bool,
    pub scrollable: bool,
    pub selected: bool,
    pub checked: bool,
    pub checkable: bool,
    pub password: bool,
    pub children: Vec<UiNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiSnapshot {
    pub captured_at: String,
    pub screen_data_url: String,
    pub screen_width: i32,
    pub screen_height: i32,
    pub node_count: usize,
    pub root: Option<UiNode>,
    pub raw_xml: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiDebugFlags {
    pub layout_bounds: bool,
    /// `"false" | "show" | "show_deuteranomaly"`
    pub overdraw: String,
}

/// Parses width and height from a PNG image's IHDR chunk (bytes 16..24, big-endian).
pub fn parse_png_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    const PNG_SIG: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    if bytes.len() < 24 || bytes[..8] != PNG_SIG || &bytes[12..16] != b"IHDR" {
        return None;
    }
    let width = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]) as i32;
    let height = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]) as i32;
    if width > 0 && height > 0 {
        Some((width, height))
    } else {
        None
    }
}

/// Parses Android UIAutomator bounds format: `"[left,top][right,bottom]"`.
pub fn parse_bounds(raw: &str) -> Option<UiBounds> {
    let s = raw.trim();
    let rest = s.strip_prefix('[')?;
    let (first, rest) = rest.split_once("][")?;
    let second = rest.strip_suffix(']')?;

    let (l_str, t_str) = first.split_once(',')?;
    let (r_str, b_str) = second.split_once(',')?;

    let left = l_str.trim().parse::<i32>().ok()?;
    let top = t_str.trim().parse::<i32>().ok()?;
    let right = r_str.trim().parse::<i32>().ok()?;
    let bottom = b_str.trim().parse::<i32>().ok()?;

    let width = (right - left).max(0);
    let height = (bottom - top).max(0);
    let center_x = left + width / 2;
    let center_y = top + height / 2;

    Some(UiBounds {
        left,
        top,
        right,
        bottom,
        width,
        height,
        center_x,
        center_y,
    })
}

/// Decodes common XML entities and numeric character references (`&#...;` and `&#x...;`).
pub fn decode_xml_entities(input: &str) -> String {
    if !input.contains('&') {
        return input.to_string();
    }

    let mut out = String::with_capacity(input.len());
    let mut rest = input;

    while let Some(amp_idx) = rest.find('&') {
        out.push_str(&rest[..amp_idx]);
        let after_amp = &rest[amp_idx + 1..];
        if let Some(semi_idx) = after_amp.find(';') {
            let entity = &after_amp[..semi_idx];
            let decoded = match entity {
                "amp" => Some('&'),
                "lt" => Some('<'),
                "gt" => Some('>'),
                "quot" => Some('"'),
                "apos" => Some('\''),
                e if e.starts_with("#x") || e.starts_with("#X") => {
                    u32::from_str_radix(&e[2..], 16)
                        .ok()
                        .and_then(char::from_u32)
                }
                e if e.starts_with('#') => e[1..].parse::<u32>().ok().and_then(char::from_u32),
                _ => None,
            };

            if let Some(ch) = decoded {
                out.push(ch);
                rest = &after_amp[semi_idx + 1..];
                continue;
            }
        }

        // Not a recognized entity, emit literal '&' and continue
        out.push('&');
        rest = after_amp;
    }

    out.push_str(rest);
    out
}

/// Strips leading/trailing non-XML noise around a `uiautomator dump` output.
pub fn extract_xml_payload(raw: &str) -> Option<String> {
    let start = raw
        .find("<?xml")
        .or_else(|| raw.find("<hierarchy"))?;
    let end_tag = "</hierarchy>";
    let end_rel = raw[start..].find(end_tag)?;
    let end = start + end_rel + end_tag.len();
    let sliced = raw[start..end].trim();
    if sliced.is_empty() {
        None
    } else {
        Some(sliced.to_string())
    }
}

fn parse_bool_attr(value: &str) -> bool {
    value.eq_ignore_ascii_case("true")
}

/// Parses XML attributes from inside a tag (after the tag name, before `>` or `/>`).
fn parse_attributes(attr_str: &str) -> Vec<(String, String)> {
    let mut attrs = Vec::new();
    let bytes = attr_str.as_bytes();
    let len = bytes.len();
    let mut i = 0;

    while i < len {
        // Skip whitespace
        while i < len && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= len || bytes[i] == b'/' {
            break;
        }

        // Attribute name
        let name_start = i;
        while i < len
            && !bytes[i].is_ascii_whitespace()
            && bytes[i] != b'='
            && bytes[i] != b'/'
        {
            i += 1;
        }
        let name = attr_str[name_start..i].to_string();
        if name.is_empty() {
            i += 1;
            continue;
        }

        // Skip whitespace before '='
        while i < len && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= len || bytes[i] != b'=' {
            continue;
        }
        i += 1; // skip '='

        // Skip whitespace after '='
        while i < len && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= len {
            break;
        }

        let quote = bytes[i];
        if quote == b'"' || quote == b'\'' {
            i += 1; // skip opening quote
            let val_start = i;
            while i < len && bytes[i] != quote {
                i += 1;
            }
            let raw_val = &attr_str[val_start..i];
            if i < len {
                i += 1; // skip closing quote
            }
            attrs.push((name, decode_xml_entities(raw_val)));
        } else {
            // Unquoted fallback
            let val_start = i;
            while i < len && !bytes[i].is_ascii_whitespace() && bytes[i] != b'/' {
                i += 1;
            }
            attrs.push((name, decode_xml_entities(&attr_str[val_start..i])));
        }
    }

    attrs
}

fn build_node_from_attrs(id: String, attrs: &[(String, String)]) -> UiNode {
    let mut node = UiNode {
        id,
        index: 0,
        text: String::new(),
        resource_id: String::new(),
        class_name: String::new(),
        package_name: String::new(),
        content_desc: String::new(),
        bounds_raw: String::new(),
        bounds: None,
        clickable: false,
        enabled: true,
        focusable: false,
        focused: false,
        scrollable: false,
        selected: false,
        checked: false,
        checkable: false,
        password: false,
        children: Vec::new(),
    };

    for (key, value) in attrs {
        match key.as_str() {
            "index" => {
                if let Ok(idx) = value.trim().parse::<usize>() {
                    node.index = idx;
                }
            }
            "text" => node.text = value.clone(),
            "resource-id" => node.resource_id = value.clone(),
            "class" => node.class_name = value.clone(),
            "package" => node.package_name = value.clone(),
            "content-desc" => node.content_desc = value.clone(),
            "bounds" => {
                node.bounds_raw = value.clone();
                node.bounds = parse_bounds(value);
            }
            "clickable" => node.clickable = parse_bool_attr(value),
            "enabled" => node.enabled = parse_bool_attr(value),
            "focusable" => node.focusable = parse_bool_attr(value),
            "focused" => node.focused = parse_bool_attr(value),
            "scrollable" => node.scrollable = parse_bool_attr(value),
            "selected" => node.selected = parse_bool_attr(value),
            "checked" => node.checked = parse_bool_attr(value),
            "checkable" => node.checkable = parse_bool_attr(value),
            "password" => node.password = parse_bool_attr(value),
            _ => {}
        }
    }

    node
}

/// Finds the end `>` of an XML tag, respecting quoted attribute values that may contain `>`.
fn find_tag_end(xml: &str, start: usize) -> Option<usize> {
    let bytes = xml.as_bytes();
    let mut i = start;
    let mut in_quote: Option<u8> = None;

    while i < bytes.len() {
        let b = bytes[i];
        match in_quote {
            Some(q) => {
                if b == q {
                    in_quote = None;
                }
            }
            None => {
                if b == b'"' || b == b'\'' {
                    in_quote = Some(b);
                } else if b == b'>' {
                    return Some(i);
                }
            }
        }
        i += 1;
    }

    None
}

/// Parses a `uiautomator dump` XML string into a root `UiNode` and total node count.
pub fn parse_ui_hierarchy_xml(xml: &str) -> Result<(Option<UiNode>, usize), String> {
    let payload = extract_xml_payload(xml)
        .ok_or_else(|| "No valid <hierarchy> XML found in uiautomator output.".to_string())?;

    let mut stack: Vec<UiNode> = Vec::new();
    let mut top_nodes: Vec<UiNode> = Vec::new();
    let mut node_counter: usize = 0;

    let mut pos = 0;
    while let Some(rel_lt) = payload[pos..].find('<') {
        let lt = pos + rel_lt;
        let after_lt = &payload[lt..];

        // Processing instruction <?...?>
        if after_lt.starts_with("<?") {
            if let Some(end_rel) = after_lt.find("?>") {
                pos = lt + end_rel + 2;
                continue;
            } else {
                break;
            }
        }

        // Comment <!-- ... -->
        if after_lt.starts_with("<!--") {
            if let Some(end_rel) = after_lt.find("-->") {
                pos = lt + end_rel + 3;
                continue;
            } else {
                break;
            }
        }

        let Some(gt) = find_tag_end(&payload, lt + 1) else {
            break;
        };

        let raw_tag = payload[lt + 1..gt].trim();
        pos = gt + 1;

        if raw_tag.is_empty() {
            continue;
        }

        // Closing tag
        if let Some(closing_name) = raw_tag.strip_prefix('/') {
            let name = closing_name.trim();
            if name == "node" {
                if let Some(finished) = stack.pop() {
                    if let Some(parent) = stack.last_mut() {
                        parent.children.push(finished);
                    } else {
                        top_nodes.push(finished);
                    }
                }
            }
            continue;
        }

        // Self-closing detection
        let (tag_body, self_closing) = if let Some(stripped) = raw_tag.strip_suffix('/') {
            (stripped.trim_end(), true)
        } else {
            (raw_tag, false)
        };

        // Split tag name and attribute section
        let (tag_name, attr_str) = match tag_body.find(|c: char| c.is_ascii_whitespace()) {
            Some(idx) => (&tag_body[..idx], &tag_body[idx..]),
            None => (tag_body, ""),
        };

        if tag_name == "node" {
            let attrs = parse_attributes(attr_str);
            let id = format!("n{node_counter}");
            node_counter += 1;
            let node = build_node_from_attrs(id, &attrs);

            if self_closing {
                if let Some(parent) = stack.last_mut() {
                    parent.children.push(node);
                } else {
                    top_nodes.push(node);
                }
            } else {
                stack.push(node);
            }
        }
    }

    // Flush any unclosed nodes gracefully
    while let Some(finished) = stack.pop() {
        if let Some(parent) = stack.last_mut() {
            parent.children.push(finished);
        } else {
            top_nodes.push(finished);
        }
    }

    if top_nodes.is_empty() {
        Ok((None, 0))
    } else if top_nodes.len() == 1 {
        Ok((Some(top_nodes.remove(0)), node_counter))
    } else {
        // Wrap multiple top-level nodes into a synthetic root container
        let total = node_counter + 1;
        let package_name = top_nodes
            .first()
            .map(|n| n.package_name.clone())
            .unwrap_or_default();
        let wrapper = UiNode {
            id: "root".to_string(),
            index: 0,
            text: String::new(),
            resource_id: String::new(),
            class_name: "hierarchy".to_string(),
            package_name,
            content_desc: String::new(),
            bounds_raw: String::new(),
            bounds: None,
            clickable: false,
            enabled: true,
            focusable: false,
            focused: false,
            scrollable: false,
            selected: false,
            checked: false,
            checkable: false,
            password: false,
            children: top_nodes,
        };
        Ok((Some(wrapper), total))
    }
}

fn normalize_overdraw_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "show" => "show".to_string(),
        "show_deuteranomaly" => "show_deuteranomaly".to_string(),
        _ => "false".to_string(),
    }
}

async fn dump_hierarchy_xml(adb_bin: &str, serial: &str) -> Result<String, String> {
    // Primary fast path: dump directly to /dev/tty
    let tty_res = run_adb(
        adb_bin,
        &["-s", serial, "exec-out", "uiautomator", "dump", "/dev/tty"],
    )
    .await;

    if let Ok(res) = tty_res {
        if let Some(xml) = extract_xml_payload(&res.stdout) {
            return Ok(xml);
        }
    }

    // Fallback: dump to /sdcard/window_dump.xml and read it back
    let dump_res = run_adb_shell(
        adb_bin,
        serial,
        "uiautomator dump /sdcard/window_dump.xml",
    )
    .await?;

    if !dump_res.success {
        return Err(format!(
            "Failed to dump UI hierarchy: {}",
            dump_res.message
        ));
    }

    let cat_res = run_adb(
        adb_bin,
        &["-s", serial, "exec-out", "cat", "/sdcard/window_dump.xml"],
    )
    .await?;

    extract_xml_payload(&cat_res.stdout).ok_or_else(|| {
        "uiautomator dump completed, but no valid <hierarchy> XML was returned.".to_string()
    })
}

pub async fn capture_ui_snapshot(adb_bin: &str, serial: &str) -> Result<UiSnapshot, String> {
    let screencap_args = ["-s", serial, "exec-out", "screencap", "-p"];
    let (png_res, xml_res) = tokio::join!(
        run_adb_bytes(adb_bin, &screencap_args),
        dump_hierarchy_xml(adb_bin, serial),
    );

    let png_bytes = png_res.map_err(|e| format!("Failed to capture screenshot: {e}"))?;
    let raw_xml = xml_res?;

    let (root, node_count) = parse_ui_hierarchy_xml(&raw_xml)?;

    let (mut screen_width, mut screen_height) =
        parse_png_dimensions(&png_bytes).unwrap_or((0, 0));

    if screen_width == 0 || screen_height == 0 {
        if let Some(ref b) = root.as_ref().and_then(|n| n.bounds.as_ref()) {
            screen_width = b.right.max(b.width);
            screen_height = b.bottom.max(b.height);
        }
    }

    let encoded = BASE64_STANDARD.encode(&png_bytes);
    let screen_data_url = format!("data:image/png;base64,{encoded}");

    Ok(UiSnapshot {
        captured_at: chrono::Utc::now().to_rfc3339(),
        screen_data_url,
        screen_width,
        screen_height,
        node_count,
        root,
        raw_xml,
    })
}

pub async fn tap_point(
    adb_bin: &str,
    serial: &str,
    x: i32,
    y: i32,
) -> Result<CommandResult, String> {
    let cmd = format!("input tap {x} {y}");
    run_adb_shell(adb_bin, serial, &cmd).await
}

pub async fn get_ui_debug_flags(adb_bin: &str, serial: &str) -> Result<UiDebugFlags, String> {
    let (layout_res, overdraw_res) = tokio::join!(
        run_adb_shell(adb_bin, serial, "getprop debug.layout"),
        run_adb_shell(adb_bin, serial, "getprop debug.hwui.overdraw"),
    );

    let layout_raw = layout_res
        .ok()
        .filter(|r| r.success)
        .map(|r| r.stdout.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let layout_bounds = layout_raw == "true" || layout_raw == "1";

    let overdraw = overdraw_res
        .ok()
        .filter(|r| r.success)
        .map(|r| normalize_overdraw_mode(&r.stdout))
        .unwrap_or_else(|| "false".to_string());

    Ok(UiDebugFlags {
        layout_bounds,
        overdraw,
    })
}

pub async fn set_layout_bounds(
    adb_bin: &str,
    serial: &str,
    enabled: bool,
) -> Result<CommandResult, String> {
    let val = if enabled { "true" } else { "false" };
    let res = run_adb_shell(adb_bin, serial, &format!("setprop debug.layout {val}")).await?;
    if !res.success {
        return Ok(CommandResult {
            success: false,
            message: format!("Failed to set debug.layout: {}", res.message),
            stdout: res.stdout,
            stderr: res.stderr,
        });
    }

    // Best-effort broadcast to trigger immediate redraw on running activities
    let _ = run_adb_shell(adb_bin, serial, SYSPROPS_TRANSACTION).await;

    Ok(CommandResult {
        success: true,
        message: if enabled {
            "Layout bounds enabled".to_string()
        } else {
            "Layout bounds disabled".to_string()
        },
        stdout: res.stdout,
        stderr: res.stderr,
    })
}

pub async fn set_gpu_overdraw(
    adb_bin: &str,
    serial: &str,
    mode: &str,
) -> Result<CommandResult, String> {
    let normalized = match mode.trim() {
        "false" | "off" | "Off" | "" => "false",
        "show" => "show",
        "show_deuteranomaly" => "show_deuteranomaly",
        other => {
            return Err(format!(
                "Invalid GPU overdraw mode '{other}'. Expected 'false', 'show', or 'show_deuteranomaly'."
            ));
        }
    };

    let res = run_adb_shell(
        adb_bin,
        serial,
        &format!("setprop debug.hwui.overdraw {normalized}"),
    )
    .await?;
    if !res.success {
        return Ok(CommandResult {
            success: false,
            message: format!("Failed to set debug.hwui.overdraw: {}", res.message),
            stdout: res.stdout,
            stderr: res.stderr,
        });
    }

    // Best-effort broadcast to trigger immediate redraw
    let _ = run_adb_shell(adb_bin, serial, SYSPROPS_TRANSACTION).await;

    let label = match normalized {
        "show" => "Show",
        "show_deuteranomaly" => "Show (Deuteranomaly)",
        _ => "Off",
    };

    Ok(CommandResult {
        success: true,
        message: format!("GPU overdraw set to {label}"),
        stdout: res.stdout,
        stderr: res.stderr,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_png_dimensions() {
        let mut fake_png = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
        fake_png.extend_from_slice(&13u32.to_be_bytes());
        fake_png.extend_from_slice(b"IHDR");
        fake_png.extend_from_slice(&1080u32.to_be_bytes());
        fake_png.extend_from_slice(&2400u32.to_be_bytes());
        assert_eq!(parse_png_dimensions(&fake_png), Some((1080, 2400)));
        assert_eq!(parse_png_dimensions(b"not a png"), None);
    }

    #[test]
    fn test_parse_bounds() {
        let b = parse_bounds("[120,300][520,420]").unwrap();
        assert_eq!(b.left, 120);
        assert_eq!(b.top, 300);
        assert_eq!(b.right, 520);
        assert_eq!(b.bottom, 420);
        assert_eq!(b.width, 400);
        assert_eq!(b.height, 120);
        assert_eq!(b.center_x, 320);
        assert_eq!(b.center_y, 360);
        assert_eq!(parse_bounds("invalid"), None);
    }

    #[test]
    fn test_decode_xml_entities() {
        let input = "Tom &amp; Jerry &lt;3&gt; &quot;hi&quot; &apos;ok&apos; &#65; &#x42;";
        assert_eq!(decode_xml_entities(input), "Tom & Jerry <3> \"hi\" 'ok' A B");
        assert_eq!(decode_xml_entities("plain text"), "plain text");
        assert_eq!(decode_xml_entities("bad &unknown; entity"), "bad &unknown; entity");
    }

    #[test]
    fn test_extract_xml_payload_strips_noise() {
        let raw = "UI hierchary dumped to: /dev/tty\n<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation=\"0\"><node index=\"0\" text=\"Hi\" bounds=\"[0,0][100,100]\" /></hierarchy>\ntrailing noise";
        let extracted = extract_xml_payload(raw).unwrap();
        assert!(extracted.starts_with("<?xml"));
        assert!(extracted.ends_with("</hierarchy>"));
    }

    #[test]
    fn test_parse_ui_hierarchy_nested_and_self_closing() {
        let sample = r#"
UI hierchary dumped to: /dev/tty
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.example.app" content-desc="" checkable="false" checked="false" clickable="false" enabled="true" focusable="false" focused="false" scrollable="false" selected="false" password="false" bounds="[0,0][1080,2400]">
    <node index="0" text="Sign &amp; Continue" resource-id="com.example.app:id/btn_submit" class="android.widget.Button" package="com.example.app" content-desc="Submit &gt; Now" checkable="false" checked="false" clickable="true" enabled="true" focusable="true" focused="false" scrollable="false" selected="false" password="false" bounds="[60,1800][1020,1960]" />
    <node index="1" text="" resource-id="com.example.app:id/list" class="androidx.recyclerview.widget.RecyclerView" package="com.example.app" content-desc="" scrollable="true" enabled="true" bounds="[0,200][1080,1700]">
      <node index="0" text="Row 1" resource-id="" class="android.widget.TextView" package="com.example.app" content-desc="" clickable="true" enabled="true" bounds="[32,240][500,320]" />
    </node>
  </node>
</hierarchy>
"#;
        let (root_opt, count) = parse_ui_hierarchy_xml(sample).unwrap();
        assert_eq!(count, 4);
        let root = root_opt.unwrap();
        assert_eq!(root.id, "n0");
        assert_eq!(root.class_name, "android.widget.FrameLayout");
        assert_eq!(root.children.len(), 2);

        let btn = &root.children[0];
        assert_eq!(btn.text, "Sign & Continue");
        assert_eq!(btn.content_desc, "Submit > Now");
        assert_eq!(btn.resource_id, "com.example.app:id/btn_submit");
        assert!(btn.clickable);
        assert!(btn.focusable);
        assert_eq!(btn.bounds.as_ref().unwrap().center_x, 540);
        assert_eq!(btn.bounds.as_ref().unwrap().center_y, 1880);

        let list = &root.children[1];
        assert!(list.scrollable);
        assert_eq!(list.children.len(), 1);
        assert_eq!(list.children[0].text, "Row 1");
    }

    #[test]
    fn test_parse_ui_hierarchy_multiple_top_nodes() {
        let sample = r#"<hierarchy rotation="0">
            <node index="0" text="A" class="android.view.View" package="pkg" bounds="[0,0][100,100]" />
            <node index="1" text="B" class="android.view.View" package="pkg" bounds="[0,100][100,200]" />
        </hierarchy>"#;
        let (root_opt, count) = parse_ui_hierarchy_xml(sample).unwrap();
        let root = root_opt.unwrap();
        assert_eq!(root.class_name, "hierarchy");
        assert_eq!(root.children.len(), 2);
        assert_eq!(count, 3);
    }

    #[test]
    fn test_parse_ui_hierarchy_invalid() {
        assert!(parse_ui_hierarchy_xml("nothing useful here").is_err());
    }
}
