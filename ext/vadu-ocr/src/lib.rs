use std::{
    collections::{HashMap, hash_map::Entry},
    path::Path,
    sync::{
        Arc, LazyLock, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};

use nsh_core::prelude::*;

mod capture;
mod recognize;
mod sensitive;

use sensitive::SensitiveBytes;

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

static REQUESTS: LazyLock<Mutex<HashMap<String, Arc<AtomicBool>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

struct RequestGuard {
    request_id: String,
    cancelled: Arc<AtomicBool>,
}

impl RequestGuard {
    fn register(request_id: String) -> Result<Self, SafeError> {
        if request_id.is_empty() || request_id.len() > 128 {
            return Err(SafeError::InvalidRequest);
        }
        let mut requests = REQUESTS.lock().unwrap_or_else(|error| error.into_inner());
        let Entry::Vacant(entry) = requests.entry(request_id.clone()) else {
            return Err(SafeError::Busy);
        };
        let cancelled = Arc::new(AtomicBool::new(false));
        entry.insert(Arc::clone(&cancelled));
        Ok(Self {
            request_id,
            cancelled,
        })
    }
}

impl Drop for RequestGuard {
    fn drop(&mut self) {
        // 同 ID 的新任务只能在当前 guard 释放后登记。
        REQUESTS
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .remove(&self.request_id);
    }
}

fn cancel_request(request_id: &str) -> bool {
    let requests = REQUESTS.lock().unwrap_or_else(|error| error.into_inner());
    let Some(cancelled) = requests.get(request_id) else {
        return false;
    };
    cancelled.store(true, Ordering::SeqCst);
    true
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
        let guard = RequestGuard::register(request_id).map_err(SafeError::into_js)?;
        blocking(move || {
            let guard = guard;
            recognize::prepare(Path::new(&cache_dir), &guard.cancelled)
        })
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
        let encoded = SensitiveBytes::new(image_png);
        let guard = RequestGuard::register(request_id).map_err(SafeError::into_js)?;
        let text = blocking(move || {
            let guard = guard;
            recognize::run(
                Path::new(&cache_dir),
                encoded,
                preserve_layout,
                &guard.cancelled,
            )
        })
        .await
        .map_err(|_| SafeError::InferenceFailed.into_js())?
        .map_err(SafeError::into_js)?;
        Ok(OcrOutput {
            text,
            format: if preserve_layout { "spatial" } else { "text" }.to_owned(),
        })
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
    use super::{RequestGuard, SafeError, cancel_request};
    use std::sync::atomic::Ordering;

    #[test]
    fn request_ids_must_be_present_and_bounded() {
        assert_eq!(
            RequestGuard::register(String::new()).err(),
            Some(SafeError::InvalidRequest)
        );
        assert_eq!(
            RequestGuard::register("x".repeat(129)).err(),
            Some(SafeError::InvalidRequest)
        );
    }

    #[test]
    fn duplicate_request_is_busy_until_guard_drops() {
        let request_id = "vadu-ocr-test-duplicate";
        let guard = RequestGuard::register(request_id.to_owned()).expect("first request");
        assert_eq!(
            RequestGuard::register(request_id.to_owned()).err(),
            Some(SafeError::Busy)
        );
        assert!(cancel_request(request_id));
        assert!(guard.cancelled.load(Ordering::SeqCst));
        drop(guard);
        let next = RequestGuard::register(request_id.to_owned()).expect("request id released");
        assert!(!next.cancelled.load(Ordering::SeqCst));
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
