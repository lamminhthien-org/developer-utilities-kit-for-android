use std::fs::File;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Instant;

use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};
use flate2::read::GzDecoder;
use once_cell::sync::OnceCell;
use rapidocr_core::config::{
    DetConfig, InferenceOptions, LimitType, PipelineConfig, RapidOcrConfig, RecConfig,
};
use rapidocr_core::RapidOcr;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

pub const DET_MODEL_FILE: &str = "ch_PP-OCRv5_det_mobile.onnx";

pub const MODEL_ID_LATIN: &str = "latin";
pub const MODEL_ID_VIETNAMESE: &str = "vietnamese";

struct ModelSpec {
    id: &'static str,
    label: &'static str,
    rec_file: &'static str,
    rec_gz_file: Option<&'static str>,
    dict_file: &'static str,
    rec_width: usize,
}

const LATIN_SPEC: ModelSpec = ModelSpec {
    id: MODEL_ID_LATIN,
    label: "PP-OCRv5 Mobile (Latin Fast)",
    rec_file: "latin_PP-OCRv5_rec_mobile.onnx",
    rec_gz_file: None,
    dict_file: "ppocrv5_latin_dict.txt",
    rec_width: 320,
};

const VIETNAMESE_SPEC: ModelSpec = ModelSpec {
    id: MODEL_ID_VIETNAMESE,
    label: "PP-OCRv6 Medium (Vietnamese)",
    rec_file: "vi_PP-OCRv6_medium_rec.onnx",
    rec_gz_file: Some("vi_PP-OCRv6_medium_rec.onnx.gz"),
    dict_file: "vi_ppocr_keys.txt",
    rec_width: 640,
};

const ALL_MODELS: [&ModelSpec; 2] = [&LATIN_SPEC, &VIETNAMESE_SPEC];

static LATIN_ENGINE: OnceCell<Mutex<RapidOcr>> = OnceCell::new();
static VIETNAMESE_ENGINE: OnceCell<Mutex<RapidOcr>> = OnceCell::new();

fn resolve_model_spec(model_id: Option<&str>) -> &'static ModelSpec {
    match model_id.unwrap_or(MODEL_ID_LATIN).to_ascii_lowercase().as_str() {
        "vi" | "vietnamese" => &VIETNAMESE_SPEC,
        _ => &LATIN_SPEC,
    }
}

fn engine_slot(spec: &ModelSpec) -> &'static OnceCell<Mutex<RapidOcr>> {
    if spec.id == MODEL_ID_VIETNAMESE {
        &VIETNAMESE_ENGINE
    } else {
        &LATIN_ENGINE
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

fn find_model_dir(app: Option<&AppHandle>) -> Option<PathBuf> {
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

fn find_rec_artifact(model_dir: &Path, spec: &ModelSpec) -> Option<(PathBuf, bool)> {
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

fn ensure_rec_model_path(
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

pub fn get_status(app: Option<&AppHandle>) -> OcrStatus {
    let model_dir = find_model_dir(app);
    let mut models = Vec::with_capacity(ALL_MODELS.len());

    let det_size = model_dir
        .as_ref()
        .and_then(|dir| std::fs::metadata(dir.join(DET_MODEL_FILE)).ok())
        .map(|m| m.len())
        .unwrap_or(0);

    for spec in ALL_MODELS {
        let artifact = model_dir
            .as_ref()
            .and_then(|dir| find_rec_artifact(dir, spec));
        let dict_ready = model_dir
            .as_ref()
            .map(|dir| dir.join(spec.dict_file).is_file())
            .unwrap_or(false);
        let ready = artifact.is_some() && dict_ready;
        let rec_size_bytes = artifact
            .and_then(|(path, _)| std::fs::metadata(path).ok())
            .map(|m| m.len())
            .unwrap_or(0);
        let loaded = engine_slot(spec).get().is_some();

        models.push(OcrModelInfo {
            id: spec.id.to_string(),
            label: spec.label.to_string(),
            ready,
            loaded,
            rec_size_bytes,
        });
    }

    let any_ready = models.iter().any(|m| m.ready);
    let any_loaded = models.iter().any(|m| m.loaded);
    let default_model = models.first();

    OcrStatus {
        ready: any_ready,
        loaded: any_loaded,
        model_name: default_model
            .map(|m| m.label.clone())
            .unwrap_or_else(|| LATIN_SPEC.label.to_string()),
        model_dir: model_dir.map(|d| d.to_string_lossy().into_owned()),
        det_size_bytes: det_size,
        rec_size_bytes: default_model.map(|m| m.rec_size_bytes).unwrap_or(0),
        models,
        message: if any_loaded {
            "OCR engine loaded and ready.".to_string()
        } else if any_ready {
            "Bundled ONNX models found (loaded on first scan).".to_string()
        } else {
            format!("Missing OCR detection model ({DET_MODEL_FILE}) in resources/ocr.")
        },
    }
}

fn get_or_init_engine(
    app: Option<&AppHandle>,
    spec: &ModelSpec,
) -> Result<&'static Mutex<RapidOcr>, String> {
    let slot = engine_slot(spec);
    if let Some(engine) = slot.get() {
        return Ok(engine);
    }

    let model_dir = find_model_dir(app).ok_or_else(|| {
        format!("Bundled OCR model directory not found. Expected {DET_MODEL_FILE} in resources/ocr.")
    })?;

    let rec_path = ensure_rec_model_path(app, &model_dir, spec)?;
    let dict_path = model_dir.join(spec.dict_file);
    if !dict_path.is_file() {
        return Err(format!(
            "Missing {} dictionary file ({}) in {}.",
            spec.label,
            spec.dict_file,
            model_dir.display()
        ));
    }

    let det = DetConfig::new(
        model_dir.join(DET_MODEL_FILE),
        960,
        LimitType::Max,
        [0.485, 0.456, 0.406],
        [0.229, 0.224, 0.225],
        0.3,
        0.5,
        1000,
        1.6,
        3,
    );
    let rec = RecConfig::new(rec_path, dict_path, [3, 48, spec.rec_width], 8);

    let mut cfg = RapidOcrConfig::new(Some(det), None, Some(rec));
    cfg.pipeline = PipelineConfig::without_cls();
    cfg.text_score = 0.45;
    cfg.min_side_len = 30;
    cfg.max_side_len = 2000;
    cfg.inference = InferenceOptions::default();

    let engine = RapidOcr::new(cfg)
        .map_err(|e| format!("Failed to initialize {} engine: {e}", spec.label))?;

    let _ = slot.set(Mutex::new(engine));
    slot.get()
        .ok_or_else(|| "Failed to store OCR engine instance".to_string())
}

pub fn decode_data_url_png(data_url: &str) -> Result<Vec<u8>, String> {
    let b64 = match data_url.split_once(",") {
        Some((prefix, payload)) if prefix.starts_with("data:") && prefix.contains("base64") => {
            payload
        }
        _ => data_url,
    };
    BASE64_STANDARD
        .decode(b64.trim())
        .map_err(|e| format!("Invalid base64 image payload: {e}"))
}

pub fn run_ocr_on_rgb_image(
    app: Option<&AppHandle>,
    img: &image::RgbImage,
    model_id: Option<&str>,
) -> Result<OcrDetectionResult, String> {
    let (width, height) = img.dimensions();
    if width == 0 || height == 0 {
        return Err("Image has zero width or height.".to_string());
    }

    let spec = resolve_model_spec(model_id);
    let engine_mutex = get_or_init_engine(app, spec)?;
    let start = Instant::now();

    let output = {
        let mut engine = engine_mutex
            .lock()
            .map_err(|_| "OCR engine lock poisoned".to_string())?;
        engine
            .run_image_timed(img)
            .map_err(|e| format!("OCR inference failed: {e}"))?
    };

    let elapsed_ms = start.elapsed().as_millis() as u64;
    let w_f = width as f32;
    let h_f = height as f32;

    let mut boxes: Vec<OcrTextBox> = output
        .output
        .lines
        .into_iter()
        .filter_map(|line| {
            let text = line.text.trim().to_string();
            if text.is_empty() {
                return None;
            }
            let pts = line.bbox.points;
            let min_x = pts.iter().map(|p| p[0]).fold(f32::INFINITY, f32::min);
            let max_x = pts.iter().map(|p| p[0]).fold(f32::NEG_INFINITY, f32::max);
            let min_y = pts.iter().map(|p| p[1]).fold(f32::INFINITY, f32::min);
            let max_y = pts.iter().map(|p| p[1]).fold(f32::NEG_INFINITY, f32::max);

            let left = (min_x.floor() as i32).clamp(0, width as i32);
            let right = (max_x.ceil() as i32).clamp(0, width as i32);
            let top = (min_y.floor() as i32).clamp(0, height as i32);
            let bottom = (max_y.ceil() as i32).clamp(0, height as i32);
            let box_w = (right - left).max(0);
            let box_h = (bottom - top).max(0);
            if box_w == 0 || box_h == 0 {
                return None;
            }
            let center_x = left + box_w / 2;
            let center_y = top + box_h / 2;

            Some(OcrTextBox {
                id: String::new(),
                text,
                confidence: line.score,
                left,
                top,
                right,
                bottom,
                width: box_w,
                height: box_h,
                center_x,
                center_y,
                norm_x: (center_x as f32) / w_f,
                norm_y: (center_y as f32) / h_f,
            })
        })
        .collect();

    boxes.sort_by(|a, b| a.top.cmp(&b.top).then_with(|| a.left.cmp(&b.left)));
    for (idx, item) in boxes.iter_mut().enumerate() {
        item.id = format!("ocr-{idx}");
    }

    Ok(OcrDetectionResult {
        boxes,
        width,
        height,
        elapsed_ms,
        model_id: spec.id.to_string(),
        model_name: spec.label.to_string(),
    })
}

pub fn run_ocr_on_data_url(
    app: Option<&AppHandle>,
    data_url: &str,
    model_id: Option<&str>,
) -> Result<OcrDetectionResult, String> {
    let bytes = decode_data_url_png(data_url)?;
    let decoded = image::load_from_memory(&bytes)
        .map_err(|e| format!("Failed to decode screenshot image: {e}"))?;
    let rgb = decoded.to_rgb8();
    run_ocr_on_rgb_image(app, &rgb, model_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_models_status_is_ready() {
        let status = get_status(None);
        assert!(status.ready, "expected bundled models to be ready: {}", status.message);
        assert_eq!(status.models.len(), 2);
        assert!(
            status.models.iter().all(|m| m.ready && m.rec_size_bytes > 0),
            "expected both latin and vietnamese models to be ready: {:?}",
            status.models
        );
    }

    #[test]
    fn ocr_runs_both_models_on_tab_a9_screenshot_if_present() {
        let path = std::env::var("OCR_TEST_IMAGE").unwrap_or_default();
        if path.is_empty() || !std::path::Path::new(&path).is_file() {
            return;
        }
        let img = image::open(&path).expect("open test image").to_rgb8();
        for model in [MODEL_ID_LATIN, MODEL_ID_VIETNAMESE] {
            let res = run_ocr_on_rgb_image(None, &img, Some(model)).expect("run OCR");
            println!(
                "OCR [{model}] ok: {} boxes in {} ms ({}x{})",
                res.boxes.len(),
                res.elapsed_ms,
                res.width,
                res.height
            );
            assert!(!res.boxes.is_empty(), "expected boxes for model {model}");
        }
    }
}
