use std::{
    path::Path,
    sync::{
        Arc, Mutex, MutexGuard, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
};

use rusto::{
    DetectTextBuilderExt, DetectTextResult, RustO, download::parse_config_with_auto_download,
};

use super::{
    SafeError,
    sensitive::{SensitiveBytes, SensitiveDynamicImage},
};

static ENGINE: OnceLock<Mutex<Option<RustO>>> = OnceLock::new();

fn check_cancelled(cancelled: &AtomicBool) -> Result<(), SafeError> {
    if cancelled.load(Ordering::SeqCst) {
        Err(SafeError::Cancelled)
    } else {
        Ok(())
    }
}

fn engine(cache_dir: &Path) -> Result<MutexGuard<'static, Option<RustO>>, SafeError> {
    let mut engine = ENGINE
        .get_or_init(|| Mutex::new(None))
        .lock()
        .map_err(|_| SafeError::ModelsUnavailable)?;
    if engine.is_none() {
        rusto::init();
        let config = serde_json::json!({
            "model": "ppocrv6-tiny",
            "cacheDir": cache_dir,
        })
        .to_string();
        let config =
            parse_config_with_auto_download(&config).map_err(|_| SafeError::ModelsUnavailable)?;
        *engine = Some(RustO::initialize(config).map_err(|_| SafeError::ModelsUnavailable)?);
    }
    Ok(engine)
}

pub(crate) fn prepare(cache_dir: &Path, cancelled: Arc<AtomicBool>) -> Result<(), SafeError> {
    check_cancelled(&cancelled)?;
    drop(engine(cache_dir)?);
    check_cancelled(&cancelled)
}

pub(crate) fn run(
    cache_dir: &Path,
    image_png: Vec<u8>,
    preserve_layout: bool,
    cancelled: Arc<AtomicBool>,
) -> Result<String, SafeError> {
    check_cancelled(&cancelled)?;
    let mut engine = engine(cache_dir)?;
    let engine = engine.as_mut().ok_or(SafeError::ModelsUnavailable)?;
    check_cancelled(&cancelled)?;

    let encoded = SensitiveBytes::new(image_png);
    let decoded = SensitiveDynamicImage::new(
        image::load_from_memory(encoded.as_slice()).map_err(|_| SafeError::InvalidImage)?,
    );
    drop(encoded);
    let width = decoded.image().width();
    let height = decoded.image().height();
    let pixels = SensitiveBytes::new(decoded.image().to_rgb8().into_raw());
    drop(decoded);
    check_cancelled(&cancelled)?;
    let result = if preserve_layout {
        engine
            .detect_text_rgb_builder(pixels.as_slice(), width, height, width as usize * 3)
            .as_spatial()
            .run()
    } else {
        engine
            .detect_text_rgb_builder(pixels.as_slice(), width, height, width as usize * 3)
            .as_lines()
            .run()
    }
    .map_err(|_| SafeError::InferenceFailed)?;
    check_cancelled(&cancelled)?;

    match result {
        DetectTextResult::Spatial(text) if preserve_layout => Ok(text),
        DetectTextResult::Structured(lines) if !preserve_layout => Ok(lines
            .into_iter()
            .map(|line| line.text.trim().to_owned())
            .filter(|line| !line.is_empty())
            .collect::<Vec<_>>()
            .join("\n")),
        _ => Err(SafeError::InferenceFailed),
    }
}

#[cfg(test)]
mod tests {
    use super::check_cancelled;
    use std::sync::atomic::AtomicBool;

    #[test]
    fn cancelled_requests_do_not_enter_inference() {
        let cancelled = AtomicBool::new(true);
        assert!(check_cancelled(&cancelled).is_err());
    }
}
