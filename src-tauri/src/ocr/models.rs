use std::fs::File;
use std::io;
use std::path::{Path, PathBuf};

use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

pub const DET_MODEL_FILE: &str = "ch_PP-OCRv5_det_mobile.onnx";

pub const MODEL_ID_LATIN: &str = "latin";
pub const MODEL_ID_VIETNAMESE: &str = "vietnamese";

pub(super) struct ModelSpec {
    pub(super) id: &'static str,
    pub(super) label: &'static str,
    pub(super) rec_file: &'static str,
    pub(super) rec_gz_file: Option<&'static str>,
    pub(super) dict_file: &'static str,
    pub(super) rec_width: usize,
}

pub(super) const LATIN_SPEC: ModelSpec = ModelSpec {
    id: MODEL_ID_LATIN,
    label: "PP-OCRv5 Mobile (Latin Fast)",
    rec_file: "latin_PP-OCRv5_rec_mobile.onnx",
    rec_gz_file: None,
    dict_file: "ppocrv5_latin_dict.txt",
    rec_width: 320,
};

pub(super) const VIETNAMESE_SPEC: ModelSpec = ModelSpec {
    id: MODEL_ID_VIETNAMESE,
    label: "PP-OCRv6 Medium (Vietnamese)",
    rec_file: "vi_PP-OCRv6_medium_rec.onnx",
    rec_gz_file: Some("vi_PP-OCRv6_medium_rec.onnx.gz"),
    dict_file: "vi_ppocr_keys.txt",
    rec_width: 640,
};

pub(super) const ALL_MODELS: [&ModelSpec; 2] = [&LATIN_SPEC, &VIETNAMESE_SPEC];

pub(super) fn resolve_model_spec(model_id: Option<&str>) -> &'static ModelSpec {
    match model_id.unwrap_or(MODEL_ID_LATIN).to_ascii_lowercase().as_str() {
        "vi" | "vietnamese" => &VIETNAMESE_SPEC,
        _ => &LATIN_SPEC,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrTextBox {
    pub id: String,
    pub text: String,
    pub confidence: f32,
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub width: i32,
    pub height: i32,
    pub center_x: i32,
    pub center_y: i32,
    pub norm_x: f32,
    pub norm_y: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrDetectionResult {
    pub boxes: Vec<OcrTextBox>,
    pub width: u32,
    pub height: u32,
    pub elapsed_ms: u64,
    pub model_id: String,
    pub model_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrModelInfo {
    pub id: String,
    pub label: String,
    pub ready: bool,
    pub loaded: bool,
    pub rec_size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrStatus {
    pub ready: bool,
    pub loaded: bool,
    pub model_name: String,
    pub model_dir: Option<String>,
    pub det_size_bytes: u64,
    pub rec_size_bytes: u64,
    pub models: Vec<OcrModelInfo>,
    pub message: String,
}

pub(super) fn find_model_dir(app: Option<&AppHandle>) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Some(handle) = app {
        if let Ok(res_dir) = handle.path().resource_dir() {
            candidates.push(res_dir.join("resources").join("ocr"));
            candidates.push(res_dir.join("ocr"));
            candidates.push(res_dir);
        }
    }

    candidates.push(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("ocr"),
    );
    candidates.push(PathBuf::from("src-tauri/resources/ocr"));
    candidates.push(PathBuf::from("resources/ocr"));

    candidates
        .into_iter()
        .find(|dir| dir.join(DET_MODEL_FILE).is_file())
}

pub(super) fn find_rec_artifact(model_dir: &Path, spec: &ModelSpec) -> Option<(PathBuf, bool)> {
    let raw = model_dir.join(spec.rec_file);
    if raw.is_file() {
        return Some((raw, false));
    }
    if let Some(gz_name) = spec.rec_gz_file {
        let gz = model_dir.join(gz_name);
        if gz.is_file() {
            return Some((gz, true));
        }
    }
    None
}

fn ocr_cache_dir(app: Option<&AppHandle>) -> PathBuf {
    if let Some(handle) = app {
        if let Ok(dir) = handle.path().app_cache_dir() {
            return dir.join("ocr");
        }
    }
    dirs::cache_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("developer-utilities-kit-for-android")
        .join("ocr")
}

pub(super) fn ensure_rec_model_path(
    app: Option<&AppHandle>,
    model_dir: &Path,
    spec: &ModelSpec,
) -> Result<PathBuf, String> {
    let (artifact_path, is_gz) = find_rec_artifact(model_dir, spec).ok_or_else(|| {
        format!(
            "Missing {} model file ({}{}) in {}.",
            spec.label,
            spec.rec_file,
            spec.rec_gz_file
                .map(|g| format!(" or {g}"))
                .unwrap_or_default(),
            model_dir.display()
        )
    })?;

    if !is_gz {
        return Ok(artifact_path);
    }

    let cache_dir = ocr_cache_dir(app);
    std::fs::create_dir_all(&cache_dir)
        .map_err(|e| format!("Failed to create OCR cache dir {}: {e}", cache_dir.display()))?;

    let extracted_path = cache_dir.join(spec.rec_file);
    if extracted_path
        .metadata()
        .map(|m| m.is_file() && m.len() > 0)
        .unwrap_or(false)
    {
        return Ok(extracted_path);
    }

    let tmp_path = cache_dir.join(format!("{}.tmp", spec.rec_file));
    let gz_file = File::open(&artifact_path)
        .map_err(|e| format!("Failed to open compressed model {}: {e}", artifact_path.display()))?;
    let mut decoder = GzDecoder::new(gz_file);
    let mut out_file = File::create(&tmp_path)
        .map_err(|e| format!("Failed to create temp model file {}: {e}", tmp_path.display()))?;
    io::copy(&mut decoder, &mut out_file)
        .map_err(|e| format!("Failed to decompress model {}: {e}", artifact_path.display()))?;
    out_file
        .sync_all()
        .map_err(|e| format!("Failed to flush extracted model {}: {e}", tmp_path.display()))?;
    drop(out_file);

    std::fs::rename(&tmp_path, &extracted_path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp_path);
        format!(
            "Failed to move extracted model into {}: {e}",
            extracted_path.display()
        )
    })?;

    Ok(extracted_path)
}
