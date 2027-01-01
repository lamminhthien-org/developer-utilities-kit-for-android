use serde::{Deserialize, Serialize};

mod commands;
mod xml;

#[cfg(test)]
mod tests;

pub use commands::*;
pub use xml::*;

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
