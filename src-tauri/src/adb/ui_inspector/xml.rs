use super::{parse_bounds, UiNode};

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
