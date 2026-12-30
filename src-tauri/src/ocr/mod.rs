use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Instant;

use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};
use once_cell::sync::OnceCell;
use rapidocr_core::config::{DetConfig, InferenceOptions, LimitType, PipelineConfig, RapidOcrConfig, RecConfig};
use rapidocr_core::RapidOcr;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

pub const DET_MODEL_FILE: &str = "ch_PP-OCRv5_det_mobile.onnx";
pub const REC_MODEL_FILE: &str = "latin_PP-OCRv5_rec_mobile.onnx";
pub const REC_DICT_FILE: &str = "ppocrv5_latin_dict.txt";
pub const MODEL_LABEL: &str = "PP-OCRv5 Mobile (Latin/ONNX)";

static OCR_ENGINE: OnceCell<Mutex<RapidOcr>> = OnceCell::new();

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
    pub model_name: String,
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

    // Dev fallback relative to executable / CARGO_MANIFEST_DIR
    candidates.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources").join("ocr"));
    candidates.push(PathBuf::from("src-tauri/resources/ocr"));
    candidates.push(PathBuf::from("resources/ocr"));

    candidates.into_iter().find(|dir| {
        dir.join(DET_MODEL_FILE).is_file()
            && dir.join(REC_MODEL_FILE).is_file()
            && dir.join(REC_DICT_FILE).is_file()
    })
}

pub fn get_status(app: Option<&AppHandle>) -> OcrStatus {
    let model_dir = find_model_dir(app);
    let loaded = OCR_ENGINE.get().is_some();

    if let Some(dir) = model_dir {
        let det_size = std::fs::metadata(dir.join(DET_MODEL_FILE))
            .map(|m| m.len())
            .unwrap_or(0);
        let rec_size = std::fs::metadata(dir.join(REC_MODEL_FILE))
            .map(|m| m.len())
            .unwrap_or(0);
        OcrStatus {
            ready: true,
            loaded,
            model_name: MODEL_LABEL.to_string(),
            model_dir: Some(dir.to_string_lossy().into_owned()),
            det_size_bytes: det_size,
            rec_size_bytes: rec_size,
            message: if loaded {
                "OCR engine loaded and ready.".to_string()
            } else {
                "Bundled ONNX models found (will load on first scan).".to_string()
            },
        }
    } else {
        OcrStatus {
            ready: false,
            loaded: false,
            model_name: MODEL_LABEL.to_string(),
            model_dir: None,
            det_size_bytes: 0,
            rec_size_bytes: 0,
            message: format!(
                "Missing OCR models ({}, {}, {}) in resources/ocr.",
                DET_MODEL_FILE, REC_MODEL_FILE, REC_DICT_FILE
            ),
        }
    }
}

fn get_or_init_engine(app: Option<&AppHandle>) -> Result<&'static Mutex<RapidOcr>, String> {
    if let Some(engine) = OCR_ENGINE.get() {
        return Ok(engine);
    }

    let model_dir = find_model_dir(app).ok_or_else(|| {
        format!(
            "Bundled OCR models not found. Expected {}, {}, {} in resources/ocr.",
            DET_MODEL_FILE, REC_MODEL_FILE, REC_DICT_FILE
        )
    })?;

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
    let rec = RecConfig::new(
        model_dir.join(REC_MODEL_FILE),
        model_dir.join(REC_DICT_FILE),
        [3, 48, 320],
        8,
    );

    let mut cfg = RapidOcrConfig::new(Some(det), None, Some(rec));
    cfg.pipeline = PipelineConfig::without_cls();
    cfg.text_score = 0.45;
    cfg.min_side_len = 30;
    cfg.max_side_len = 2000;
    cfg.inference = InferenceOptions::default();

    let engine =
        RapidOcr::new(cfg).map_err(|e| format!("Failed to initialize PaddleOCR/ONNX engine: {e}"))?;

    let _ = OCR_ENGINE.set(Mutex::new(engine));
    OCR_ENGINE
        .get()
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
) -> Result<OcrDetectionResult, String> {
    let (width, height) = img.dimensions();
    if width == 0 || height == 0 {
        return Err("Image has zero width or height.".to_string());
    }

    let engine_mutex = get_or_init_engine(app)?;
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

    // Sort top-to-bottom, then left-to-right for predictable browsing
    boxes.sort_by(|a, b| a.top.cmp(&b.top).then_with(|| a.left.cmp(&b.left)));
    for (idx, item) in boxes.iter_mut().enumerate() {
        item.id = format!("ocr-{idx}");
    }

    Ok(OcrDetectionResult {
        boxes,
        width,
        height,
        elapsed_ms,
        model_name: MODEL_LABEL.to_string(),
    })
}

pub fn run_ocr_on_data_url(
    app: Option<&AppHandle>,
    data_url: &str,
) -> Result<OcrDetectionResult, String> {
    let bytes = decode_data_url_png(data_url)?;
    let decoded = image::load_from_memory(&bytes)
        .map_err(|e| format!("Failed to decode screenshot image: {e}"))?;
    let rgb = decoded.to_rgb8();
    run_ocr_on_rgb_image(app, &rgb)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_models_status_is_ready() {
        let status = get_status(None);
        assert!(status.ready, "expected bundled models to be ready: {}", status.message);
        assert!(status.det_size_bytes > 0);
        assert!(status.rec_size_bytes > 0);
    }

    #[test]
    fn ocr_runs_on_tab_a9_screenshot_if_present() {
        let path = std::env::var("OCR_TEST_IMAGE").unwrap_or_default();
        if path.is_empty() || !std::path::Path::new(&path).is_file() {
            return;
        }
        let img = image::open(&path).expect("open test image").to_rgb8();
        let res = run_ocr_on_rgb_image(None, &img).expect("run OCR");
        println!(
            "OCR ok: {} boxes in {} ms ({}x{})",
            res.boxes.len(),
            res.elapsed_ms,
            res.width,
            res.height
        );
        for b in &res.boxes {
            println!(
                "  [{:.2}] ({:4}, {:4}) '{}'",
                b.confidence, b.center_x, b.center_y, b.text
            );
        }
        assert!(!res.boxes.is_empty(), "expected at least one text box");
    }
}
