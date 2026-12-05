use std::{
    collections::HashMap,
    path::Path,
    sync::{
        Arc, Mutex, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
};

use nsh_core::prelude::*;

mod capture;
mod recognize;
mod sensitive;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum SafeError {
    Cancelled,
    Busy,
    InvalidRequest,
    ModelsUnavailable,
    InvalidImage,
    InferenceFailed,
}

impl SafeError {
    pub(crate) fn code(self) -> &'static str {
        match self {
            Self::Cancelled => "ERR_VADU_OCR_CANCELLED",
            Self::Busy => "ERR_VADU_OCR_BUSY",
            Self::InvalidRequest => "ERR_VADU_OCR_INVALID_REQUEST",
            Self::ModelsUnavailable => "ERR_VADU_OCR_MODELS_UNAVAILABLE",
            Self::InvalidImage => "ERR_VADU_OCR_INVALID_IMAGE",
            Self::InferenceFailed => "ERR_VADU_OCR_INFERENCE_FAILED",
        }
    }

    pub(crate) fn into_js(self) -> JsError {
        let message = match self {
            Self::Cancelled => "OCR 已取消",
            Self::Busy => "OCR 任务正在运行",
            Self::InvalidRequest => "OCR 请求无效",
            Self::ModelsUnavailable => "OCR 模型不可用",
            Self::InvalidImage => "OCR 图像无效",
            Self::InferenceFailed => "OCR 识别失败",
        };
        JsError::Error(message.to_owned()).with_code(self.code())
    }
}

static REQUESTS: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();

fn requests() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    REQUESTS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn register_request(request_id: &str) -> Result<Arc<AtomicBool>, SafeError> {
    if request_id.is_empty() || request_id.len() > 128 {
        return Err(SafeError::InvalidRequest);
    }
    let mut requests = requests().lock().unwrap_or_else(|error| error.into_inner());
    if requests.contains_key(request_id) {
        return Err(SafeError::Busy);
    }
    let cancelled = Arc::new(AtomicBool::new(false));
    requests.insert(request_id.to_owned(), Arc::clone(&cancelled));
    Ok(cancelled)
}

fn cancel_request(request_id: &str) -> bool {
    let requests = requests().lock().unwrap_or_else(|error| error.into_inner());
    requests.get(request_id).is_some_and(|cancelled| {
        cancelled.store(true, Ordering::SeqCst);
        true
    })
}

struct RequestGuard {
    request_id: String,
    cancelled: Arc<AtomicBool>,
}

impl Drop for RequestGuard {
    fn drop(&mut self) {
        let mut requests = requests().lock().unwrap_or_else(|error| error.into_inner());
        if requests
            .get(&self.request_id)
            .is_some_and(|current| Arc::ptr_eq(current, &self.cancelled))
        {
            requests.remove(&self.request_id);
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, JsObject)]
pub struct OcrOutput {
    pub text: String,
    pub format: String,
}

fn capture_error(error: capture::CaptureError) -> JsError {
    let (code, message) = match error {
        capture::CaptureError::InvalidRegion => {
            ("ERR_VADU_OCR_CAPTURE_INVALID_REGION", "OCR 选区无效")
        }
        capture::CaptureError::OutOfBounds => {
            ("ERR_VADU_OCR_CAPTURE_OUT_OF_BOUNDS", "OCR 选区超出屏幕范围")
        }
        capture::CaptureError::TooLarge => ("ERR_VADU_OCR_CAPTURE_TOO_LARGE", "OCR 选区过大"),
        capture::CaptureError::PermissionDenied => {
            ("ERR_VADU_OCR_CAPTURE_PERMISSION", "需要屏幕录制权限")
        }
        capture::CaptureError::Failed => ("ERR_VADU_OCR_CAPTURE_FAILED", "OCR 截图失败"),
    };
    JsError::Error(message.to_owned()).with_code(code)
}

/// 本地 PP-OCRv6 Tiny FP32 识别入口。
#[module]
pub struct Ocr;

#[module]
impl Ocr {
    /// 取消已登记的识别任务；任务不存在时为 false。
    pub fn cancel(request_id: String) -> bool {
        cancel_request(&request_id)
    }

    /// 初始化或下载默认模型；截图在模型准备完成后才会捕获。
    pub async fn prepare(cache_dir: String, request_id: String) -> Result<(), JsError> {
        let cancelled = register_request(&request_id).map_err(SafeError::into_js)?;
        let _guard = RequestGuard {
            request_id,
            cancelled: Arc::clone(&cancelled),
        };
        blocking(move || recognize::prepare(Path::new(&cache_dir), cancelled))
            .await
            .map_err(|_| SafeError::ModelsUnavailable.into_js())?
            .map_err(SafeError::into_js)
    }

    /// 识别内存中的 PNG；截图不写入磁盘，模型缓存在应用数据目录。
    pub async fn recognize(
        cache_dir: String,
        image_png: Vec<u8>,
        preserve_layout: bool,
        request_id: String,
    ) -> Result<OcrOutput, JsError> {
        let cancelled = register_request(&request_id).map_err(SafeError::into_js)?;
        let _guard = RequestGuard {
            request_id,
            cancelled: std::sync::Arc::clone(&cancelled),
        };
        let result = blocking(move || {
            recognize::run(Path::new(&cache_dir), image_png, preserve_layout, cancelled)
        })
        .await;
        match result {
            Ok(result) => result
                .map(|text| OcrOutput {
                    text,
                    format: if preserve_layout { "spatial" } else { "text" }.to_owned(),
                })
                .map_err(SafeError::into_js),
            Err(_) => Err(SafeError::InferenceFailed.into_js()),
        }
    }
}

#[native_module("vadu-ocr")]
fn native(registry: &mut Registry) {
    registry.module::<Ocr>();
    registry.module::<ScreenCapture>();
}

/// 屏幕区域截图与 macOS 屏幕录制权限。
#[module]
pub struct ScreenCapture;

#[module]
impl ScreenCapture {
    /// 截取屏幕点坐标中的区域，返回物理像素 PNG。
    pub async fn capture_region(
        region: capture::ScreenRegion,
    ) -> Result<capture::CaptureOutput, JsError> {
        blocking(move || capture::capture_region(region))
            .await
            .map_err(|_| capture_error(capture::CaptureError::Failed))?
            .map_err(capture_error)
    }

    /// 屏幕录制权限是否已授予；非 macOS 恒为 true。
    pub fn screen_recording_granted() -> bool {
        capture::screen_recording_granted()
    }

    /// 请求屏幕录制权限；非 macOS 直接返回 true。
    pub async fn request_screen_recording() -> bool {
        #[cfg(target_os = "macos")]
        {
            run_on_main_thread(capture::request_screen_recording)
                .await
                .unwrap_or(false)
        }
        #[cfg(not(target_os = "macos"))]
        {
            true
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{SafeError, cancel_request, register_request};
    use std::sync::{Arc, atomic::Ordering};

    #[test]
    fn request_ids_must_be_present_and_bounded() {
        assert_eq!(register_request("").err(), Some(SafeError::InvalidRequest));
        assert_eq!(
            register_request(&"x".repeat(129)).err(),
            Some(SafeError::InvalidRequest)
        );
    }

    #[test]
    fn duplicate_request_is_busy_until_guard_drops() {
        let request_id = "vadu-ocr-test-duplicate";
        let cancelled = register_request(request_id).expect("first request");
        let guard = super::RequestGuard {
            request_id: request_id.to_owned(),
            cancelled: Arc::clone(&cancelled),
        };
        assert_eq!(register_request(request_id).err(), Some(SafeError::Busy));
        assert!(cancel_request(request_id));
        assert!(cancelled.load(Ordering::SeqCst));
        drop(guard);
        let second = register_request(request_id).expect("request id released");
        drop(super::RequestGuard {
            request_id: request_id.to_owned(),
            cancelled: second,
        });
    }

    #[test]
    fn safe_error_codes_are_stable() {
        assert_eq!(SafeError::Cancelled.code(), "ERR_VADU_OCR_CANCELLED");
        assert_eq!(
            SafeError::ModelsUnavailable.code(),
            "ERR_VADU_OCR_MODELS_UNAVAILABLE"
        );
        assert_eq!(
            SafeError::InferenceFailed.code(),
            "ERR_VADU_OCR_INFERENCE_FAILED"
        );
    }
}
