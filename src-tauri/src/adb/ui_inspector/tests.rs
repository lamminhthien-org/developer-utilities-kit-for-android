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
