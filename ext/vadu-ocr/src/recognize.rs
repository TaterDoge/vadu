use std::{
    path::Path,
    sync::{
        Mutex, MutexGuard, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
};

use rusto::{
    DetectionRunOptions, EngineSession, GlobalConfig, InitializeConfig, TextDetector,
    TextRecognizer, TextResult, download::parse_config_with_auto_download,
};
use rusto_core::{
    Mat, Point2f,
    ctc::CtcDecoder,
    geometry::{OpRecord, apply_vertical_padding, get_rotate_crop_image, map_boxes_to_original},
    image::{INTER_LINEAR, Size, resize},
    spatial::{build_text_results, cluster_text_results_into_lines, to_spatial_text},
};

use super::{
    SafeError,
    sensitive::{SensitiveBytes, SensitiveRgbaImage},
};

/// 保留截图的原始检测尺度。过大时再缩小，避免窄条截图被默认短边 960 大幅放大。
const DET_MAX_SIDE: i32 = 2000;
const DET_MIN_SIDE: i32 = 128;
const SCRIPT_MIN_SCORE: f32 = 0.9;

type TextBox = [Point2f; 4];

struct Engines {
    detector: TextDetector,
    base: TextRecognizer,
    korean: Option<TextRecognizer>,
    japanese: Option<TextRecognizer>,
    global: GlobalConfig,
}

struct RecognizedText {
    boxes: Vec<TextBox>,
    texts: Vec<String>,
    lines: Vec<TextResult>,
}

static ENGINES: OnceLock<Mutex<Option<Engines>>> = OnceLock::new();

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Engine {
    Rusto,
    Vision,
}

impl Engine {
    pub(crate) fn parse(value: &str) -> Result<Self, SafeError> {
        match value {
            "rusto" => Ok(Self::Rusto),
            "vision" => Ok(Self::Vision),
            _ => Err(SafeError::InvalidRequest),
        }
    }
}

pub(crate) fn check_cancelled(cancelled: &AtomicBool) -> Result<(), SafeError> {
    if cancelled.load(Ordering::SeqCst) {
        Err(SafeError::Cancelled)
    } else {
        Ok(())
    }
}

fn model_config(lang: Option<&str>, cache_dir: &Path) -> Result<InitializeConfig, SafeError> {
    let mut config = serde_json::json!({ "model": "ppocrv6-tiny", "cacheDir": cache_dir });
    if let Some(lang) = lang {
        config["lang"] = serde_json::Value::String(lang.to_owned());
    }
    parse_config_with_auto_download(&config.to_string()).map_err(|_| SafeError::ModelsUnavailable)
}

fn recognizer(config: InitializeConfig) -> Result<TextRecognizer, SafeError> {
    // 沿用 RustO 整条流水线的字典优先级，显式词表优先于模型内嵌字典。
    let Some(keys) = config.rec.rec_keys_path.as_ref() else {
        return TextRecognizer::new(config.rec).map_err(|_| SafeError::ModelsUnavailable);
    };
    let decoder = CtcDecoder::from_keys_file(keys).map_err(|_| SafeError::ModelsUnavailable)?;
    let session =
        EngineSession::from_rec_config(&config.rec).map_err(|_| SafeError::ModelsUnavailable)?;
    Ok(TextRecognizer::with_session(config.rec, session, decoder))
}

fn engines(cache_dir: &Path) -> Result<MutexGuard<'static, Option<Engines>>, SafeError> {
    let mut engines = ENGINES
        .get_or_init(|| Mutex::new(None))
        .lock()
        .map_err(|_| SafeError::ModelsUnavailable)?;
    if engines.is_none() {
        rusto::init();
        let config = model_config(None, cache_dir)?;
        let global = config.global.clone();
        let detector =
            TextDetector::new(config.det.clone()).map_err(|_| SafeError::ModelsUnavailable)?;
        *engines = Some(Engines {
            detector,
            base: recognizer(config)?,
            korean: model_config(Some("ko"), cache_dir)
                .and_then(recognizer)
                .ok(),
            japanese: model_config(Some("ja"), cache_dir)
                .and_then(recognizer)
                .ok(),
            global,
        });
    }
    Ok(engines)
}

fn detection_options(width: i32, height: i32) -> DetectionRunOptions {
    let short = width.min(height);
    let long = width.max(height).max(1);
    // 极小选区适量放大，且长边仍不超过检测预算。
    let min_side =
        DET_MIN_SIDE.min((i64::from(DET_MAX_SIDE) * i64::from(short) / i64::from(long)) as i32);
    let (limit_type, limit_side_len) = if long <= DET_MAX_SIDE && short < min_side {
        ("min", min_side)
    } else {
        ("max", DET_MAX_SIDE)
    };
    DetectionRunOptions {
        limit_type: Some(limit_type.to_owned()),
        limit_side_len: Some(limit_side_len),
        ..Default::default()
    }
}

fn text_boxes(engines: &mut Engines, image: &Mat) -> Result<Vec<TextBox>, SafeError> {
    let mut offsets = OpRecord::new();
    let mut detection_image = image.clone();
    let long = image.cols().max(image.rows());
    if long > DET_MAX_SIDE {
        // 先缩放再补边；极长选区不按原始宽度分配补边图，裁图仍取原始像素。
        let scale = DET_MAX_SIDE as f64 / f64::from(long);
        let width = ((f64::from(image.cols()) * scale).round() as i32).max(1);
        let height = ((f64::from(image.rows()) * scale).round() as i32).max(1);
        resize(
            image,
            &mut detection_image,
            Size::new(width, height),
            INTER_LINEAR,
        )
        .map_err(|_| SafeError::InferenceFailed)?;
        offsets.insert(
            "preprocess".to_owned(),
            [
                ("ratio_w".to_owned(), image.cols() as f32 / width as f32),
                ("ratio_h".to_owned(), image.rows() as f32 / height as f32),
            ]
            .into(),
        );
    }
    let (padded, offsets) = apply_vertical_padding(
        &detection_image,
        offsets,
        engines.global.width_height_ratio,
        engines.global.min_height,
    )
    .map_err(|_| SafeError::InferenceFailed)?;
    let options = detection_options(padded.cols(), padded.rows());
    let mut boxes = engines
        .detector
        .run_with_options(&padded, Some(&options), None)
        .map_err(|_| SafeError::InferenceFailed)?
        .boxes
        .unwrap_or_default();
    map_boxes_to_original(&mut boxes, &offsets, image.rows(), image.cols());
    engines.detector.sorted_boxes(&mut boxes);
    Ok(boxes)
}

fn has_hangul(text: &str) -> bool {
    text.chars().any(|c| ('\u{ac00}'..='\u{d7a3}').contains(&c))
}

fn has_kana(text: &str) -> bool {
    text.chars().any(|c| {
        matches!(c, '\u{3041}'..='\u{3096}' | '\u{30a1}'..='\u{30fa}' | '\u{ff66}'..='\u{ff6f}' | '\u{ff71}'..='\u{ff9d}')
    })
}

fn has_han(text: &str) -> bool {
    text.chars().any(|c| ('\u{4e00}'..='\u{9fff}').contains(&c))
}

fn reads_script(lines: &[TextResult], script: fn(&str) -> bool) -> bool {
    lines
        .iter()
        .any(|line| line.score >= SCRIPT_MIN_SCORE && script(&line.text))
}

fn read_text(
    recognizer: &mut TextRecognizer,
    crops: &[Mat],
    boxes: &[TextBox],
    min_score: f32,
    cancelled: &AtomicBool,
) -> Result<RecognizedText, SafeError> {
    check_cancelled(cancelled)?;
    let output = recognizer
        .run(crops, false)
        .map_err(|_| SafeError::InferenceFailed)?;
    check_cancelled(cancelled)?;
    let mut kept = RecognizedText {
        boxes: Vec::new(),
        texts: Vec::new(),
        lines: Vec::new(),
    };
    let mut scores = Vec::new();
    for ((&bounds, text), score) in boxes.iter().zip(output.txts).zip(output.scores) {
        if score >= min_score {
            kept.boxes.push(bounds);
            kept.texts.push(text);
            scores.push(score);
        }
    }
    kept.lines = cluster_text_results_into_lines(
        build_text_results(&kept.boxes, &kept.texts, &scores),
        0.5,
        0.4,
    );
    Ok(kept)
}

/// 基座把部分韩文、日文读成汉字；需要时用相同的文字裁图验证脚本。
fn choose(
    engines: &mut Engines,
    crops: &[Mat],
    boxes: &[TextBox],
    cancelled: &AtomicBool,
) -> Result<RecognizedText, SafeError> {
    let min_score = engines.global.text_score;
    let base = read_text(&mut engines.base, crops, boxes, min_score, cancelled)?;
    if !base.lines.is_empty() && !base.lines.iter().any(|line| has_han(&line.text)) {
        return Ok(base);
    }
    if let Some(engine) = engines.korean.as_mut() {
        let korean = read_text(engine, crops, boxes, min_score, cancelled)?;
        if reads_script(&korean.lines, has_hangul) {
            return Ok(korean);
        }
    }
    if let Some(engine) = engines.japanese.as_mut() {
        let japanese = read_text(engine, crops, boxes, min_score, cancelled)?;
        if reads_script(&japanese.lines, has_kana) {
            return Ok(japanese);
        }
    }
    Ok(base)
}

pub(crate) fn prepare(
    cache_dir: &Path,
    engine: Engine,
    cancelled: &AtomicBool,
) -> Result<(), SafeError> {
    check_cancelled(cancelled)?;
    if engine == Engine::Vision {
        #[cfg(target_os = "macos")]
        return Ok(());
        #[cfg(not(target_os = "macos"))]
        return Err(SafeError::ModelsUnavailable);
    }
    drop(engines(cache_dir)?);
    check_cancelled(cancelled)
}

pub(crate) fn run(
    cache_dir: &Path,
    crop: SensitiveRgbaImage,
    engine: Engine,
    cancelled: &AtomicBool,
) -> Result<String, SafeError> {
    match engine {
        Engine::Rusto => run_rusto(cache_dir, crop, cancelled),
        Engine::Vision => {
            #[cfg(target_os = "macos")]
            {
                crate::vision::recognize(crop, cancelled)
            }
            #[cfg(not(target_os = "macos"))]
            {
                let _ = (crop, cancelled);
                Err(SafeError::ModelsUnavailable)
            }
        }
    }
}

fn run_rusto(
    cache_dir: &Path,
    crop: SensitiveRgbaImage,
    cancelled: &AtomicBool,
) -> Result<String, SafeError> {
    check_cancelled(cancelled)?;
    let mut engines = engines(cache_dir)?;
    let engines = engines.as_mut().ok_or(SafeError::ModelsUnavailable)?;
    check_cancelled(cancelled)?;

    let (width, height) = crop.image().dimensions();
    let rgb: image::RgbImage = image::buffer::ConvertBuffer::convert(crop.image());
    let pixels = SensitiveBytes::new(rgb.into_raw());
    drop(crop);
    let image = Mat::from_rgb_stride(width, height, width as usize * 3, pixels.as_slice())
        .map_err(|_| SafeError::InvalidImage)?;
    drop(pixels);
    check_cancelled(cancelled)?;

    let boxes = text_boxes(engines, &image)?;
    check_cancelled(cancelled)?;
    if boxes.is_empty() {
        return Ok(String::new());
    }
    let crops = boxes
        .iter()
        .map(|bounds| {
            check_cancelled(cancelled)?;
            get_rotate_crop_image(&image, bounds).map_err(|_| SafeError::InferenceFailed)
        })
        .collect::<Result<Vec<_>, _>>()?;
    drop(image);
    let winner = choose(engines, &crops, &boxes, cancelled)?;
    check_cancelled(cancelled)?;
    Ok(to_spatial_text(
        &winner.boxes,
        &winner.texts,
        engines.global.y_threshold_multiplier,
        engines.global.x_threshold_multiplier,
    ))
}

#[cfg(test)]
mod tests {
    use super::{
        Engine, check_cancelled, detection_options, has_han, has_hangul, has_kana, reads_script,
    };
    use rusto::TextResult;
    use std::sync::atomic::AtomicBool;

    fn line(text: &str, score: f32) -> TextResult {
        TextResult::from_coords(0.0, 0.0, 10.0, 10.0, text.to_owned(), score)
    }

    #[test]
    fn engine_names_are_validated() {
        assert_eq!(Engine::parse("rusto").ok(), Some(Engine::Rusto));
        assert_eq!(Engine::parse("vision").ok(), Some(Engine::Vision));
        assert!(Engine::parse("unknown").is_err());
    }

    #[test]
    fn cancelled_requests_do_not_enter_inference() {
        let cancelled = AtomicBool::new(true);
        assert!(check_cancelled(&cancelled).is_err());
    }

    #[test]
    fn detector_keeps_normal_scale_and_bounds_narrow_regions() {
        let normal = detection_options(720, 180);
        assert_eq!(normal.limit_type.as_deref(), Some("max"));
        assert_eq!(normal.limit_side_len, Some(2000));
        let small = detection_options(90, 50);
        assert_eq!(small.limit_type.as_deref(), Some("min"));
        assert_eq!(small.limit_side_len, Some(128));
        let strip = detection_options(1800, 36);
        assert_eq!(strip.limit_side_len, Some(40));
        let large = detection_options(4000, 36);
        assert_eq!(large.limit_type.as_deref(), Some("max"));
        assert_eq!(large.limit_side_len, Some(2000));
    }

    #[test]
    fn scripts_are_detected_by_character() {
        assert!(has_hangul("안녕하세요"));
        assert!(!has_hangul("こんにちは"));
        assert!(has_kana("こんにちは"));
        assert!(!has_kana("你好・世界！"));
        assert!(!has_kana("ー・゛"));
        assert!(has_kana("ｶﾅ"));
        assert!(!has_kana("你好，世界"));
        assert!(has_han("你好，世界"));
        assert!(!has_han("Hello OCR"));
    }

    #[test]
    fn script_needs_confident_characters() {
        assert!(reads_script(&[line("로그인", 0.99)], has_hangul));
        assert!(reads_script(
            &[line("모문", 0.53), line("안녕", 0.99)],
            has_hangul
        ));
        assert!(!reads_script(&[line("모문", 0.53)], has_hangul));
        assert!(!reads_script(&[line("lello 이", 0.59)], has_hangul));
        assert!(reads_script(&[line("こんにちは", 1.0)], has_kana));
        assert!(!reads_script(&[line("斗凹Ü人", 0.62)], has_kana));
    }
}
