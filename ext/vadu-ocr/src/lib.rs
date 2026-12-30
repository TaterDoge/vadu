use std::{
    collections::{HashMap, hash_map::Entry},
    path::Path,
    sync::{
        Arc, LazyLock, Mutex,
        atomic::{AtomicBool, AtomicU64, Ordering},
    },
};

use nsh_core::prelude::*;

mod capture;
mod models;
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

static REQUESTS: LazyLock<Mutex<HashMap<String, Arc<AtomicBool>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

static FROZEN: Mutex<Option<(String, Arc<capture::FrozenSnapshot>)>> = Mutex::new(None);
static NEXT_FREEZE: AtomicU64 = AtomicU64::new(1);

// 识别和取消都只能取走自己的冻结帧，迟到的旧任务不能清掉新帧。
fn take_frozen(id: &str) -> Option<Arc<capture::FrozenSnapshot>> {
    FROZEN
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .take_if(|(current, _)| current == id)
        .map(|(_, snapshot)| snapshot)
}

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
        capture::CaptureError::DisplayMismatch => {
            ("ERR_VADU_OCR_DISPLAY_MISMATCH", "OCR 显示器布局不匹配")
        }
        capture::CaptureError::Failed => ("ERR_VADU_OCR_CAPTURE_FAILED", "OCR 截图失败"),
    };
    JsError::Error(message.to_owned()).with_code(code)
}

/// 本地截图识别。
#[module]
pub struct Ocr;

#[module]
impl Ocr {
    /// 取消已登记的识别任务；任务不存在时为 false。
    pub fn cancel(request_id: String) -> bool {
        cancel_request(&request_id)
    }

    /// 启动时后台校验并补齐模型，下载与单次截图的生命周期独立。
    pub async fn ensure_models(
        cache_dir: String,
        supplementary: bool,
        on_progress: Callback<u32>,
    ) -> Result<(), JsError> {
        // JS 回调留在宿主线程，下载线程只发送变化的整数百分比。
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
        let task = blocking(move || {
            models::ensure(Path::new(&cache_dir), supplementary, |percent| {
                let _ = tx.send(percent);
            })
        });
        while let Some(percent) = rx.recv().await {
            let _ = on_progress.call_async(percent).await;
        }
        task.await
            .map_err(|_| SafeError::ModelsUnavailable.into_js())?
            .map_err(|_| SafeError::ModelsUnavailable.into_js())
    }

    /// 仅从本地初始化识别器。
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

    /// 消费指定冻结帧，只将识别文本返回窗口。
    pub async fn recognize(
        cache_dir: String,
        id: String,
        region: capture::ScreenRegion,
        request_id: String,
    ) -> Result<String, JsError> {
        let guard = RequestGuard::register(request_id).map_err(SafeError::into_js)?;
        let snapshot =
            take_frozen(&id).ok_or_else(|| capture_error(capture::CaptureError::Failed))?;
        blocking(move || {
            let guard = guard;
            recognize::check_cancelled(&guard.cancelled).map_err(SafeError::into_js)?;
            let crop = capture::crop_frozen(&snapshot, region).map_err(capture_error)?;
            drop(snapshot);
            recognize::run(Path::new(&cache_dir), crop, &guard.cancelled)
                .map_err(SafeError::into_js)
        })
        .await
        .map_err(|_| SafeError::InferenceFailed.into_js())?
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
    /// 冻结所有显示器画面；框选遮罩显示该静态图片，OCR 只从冻结像素裁切。
    pub async fn freeze(
        layout: Vec<nsh_core::desktop::Display>,
    ) -> Result<capture::FrozenCapture, JsError> {
        let (displays, snapshot) = blocking(move || capture::freeze_displays(layout))
            .await
            .map_err(|_| capture_error(capture::CaptureError::Failed))?
            .map_err(capture_error)?;
        let id = format!("frozen-{}", NEXT_FREEZE.fetch_add(1, Ordering::Relaxed));
        *FROZEN.lock().unwrap_or_else(|error| error.into_inner()) =
            Some((id.clone(), Arc::new(snapshot)));
        Ok(capture::FrozenCapture { id, displays })
    }

    /// 只在取引用时加锁，拖选完成或取消无需等待 PNG 编码。
    pub async fn preview(id: String, index: u32) -> Result<String, JsError> {
        blocking(move || {
            let snapshot = FROZEN
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .as_ref()
                .filter(|(current, _)| current == &id)
                .map(|(_, snapshot)| Arc::clone(snapshot))
                .ok_or(capture::CaptureError::Failed)?;
            let src = snapshot.preview(index)?;
            // 快速框选时避免再把大字符串传给已关闭的窗口。
            if !FROZEN
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .as_ref()
                .is_some_and(|(current, _)| current == &id)
            {
                return Ok(String::new());
            }
            Ok(src)
        })
        .await
        .map_err(|_| capture_error(capture::CaptureError::Failed))?
        .map_err(capture_error)
    }

    /// 放弃未裁切的冻结画面，释放截图像素。
    pub fn release_frozen(id: String) -> bool {
        take_frozen(&id).is_some()
    }

    /// 屏幕录制权限是否已授予；非 macOS 恒为 true。
    pub fn screen_recording_granted() -> bool {
        capture::screen_recording_granted()
    }

    /// 请求屏幕录制权限；非 macOS 直接返回 true。
    pub async fn request_screen_recording() -> bool {
        #[cfg(target_os = "macos")]
        {
            run_on_main_thread(|| objc2_core_graphics::CGRequestScreenCaptureAccess())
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
    use super::{FROZEN, RequestGuard, SafeError, ScreenCapture, cancel_request, take_frozen};
    use std::sync::atomic::Ordering;

    #[test]
    fn only_the_matching_task_can_consume_or_release_a_frame_once() {
        *FROZEN.lock().unwrap() = Some(("current".into(), Default::default()));
        assert!(!ScreenCapture::release_frozen("previous".into()));
        assert!(take_frozen("previous").is_none());
        assert!(take_frozen("current").is_some());
        assert!(!ScreenCapture::release_frozen("current".into()));

        *FROZEN.lock().unwrap() = Some(("next".into(), Default::default()));
        assert!(ScreenCapture::release_frozen("next".into()));
        assert!(take_frozen("next").is_none());
    }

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
