use std::path::Path;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use nsh_core::prelude::*;

use super::{Pointer, PointerPosition, platform};

const LIFETIME: Duration = Duration::from_secs(5);
const SETTLE: Duration = Duration::from_millis(50);
static MONITOR: Mutex<Option<Monitor>> = Mutex::new(None);
static NEXT_ID: AtomicU32 = AtomicU32::new(1);

/// 一次划词的快照。坐标在松开鼠标时确定，读取选区不会更新它。
#[derive(Clone, JsObject)]
pub struct TextSelection {
    pub id: u32,
    pub text: String,
    pub pointer: PointerPosition,
}

struct Gesture {
    id: u32,
    source: u32,
    time: Instant,
    point: (f64, f64),
}

struct Cached {
    source: u32,
    time: Instant,
    selection: TextSelection,
}

#[derive(Default)]
struct State {
    stopped: bool,
    id: u32,
    down: Option<(f64, f64)>,
    click: Option<(Instant, (f64, f64))>,
    cached: Option<Cached>,
    #[cfg(target_os = "linux")]
    primary_changed: bool,
}

fn nearby(a: (f64, f64), b: (f64, f64)) -> bool {
    (a.0 - b.0).powi(2) + (a.1 - b.1).powi(2) < 9.0
}

impl State {
    fn invalidate(&mut self) {
        self.id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
        self.down = None;
        self.cached = None;
    }

    fn stop(&mut self) {
        self.stopped = true;
        self.invalidate();
    }

    fn release(&mut self, point: (f64, f64), source: u32, time: Instant) -> Option<Gesture> {
        let down = self.down.take()?;
        if nearby(down, point) {
            let last = self.click.replace((time, point));
            if !last.is_some_and(|(at, previous)| {
                time.duration_since(at) < Duration::from_millis(500) && nearby(previous, point)
            }) {
                return None;
            }
        } else {
            self.click = None;
        }
        Some(Gesture {
            id: self.id,
            source,
            time,
            point,
        })
    }

    fn accepts(&self, gesture: &Gesture) -> bool {
        !self.stopped && self.id == gesture.id && gesture.time.elapsed() < LIFETIME
    }

    fn snapshot(&mut self, source: Option<u32>, take: Option<u32>) -> Option<TextSelection> {
        let item = self.cached.as_ref()?;
        if Some(item.source) != source || item.time.elapsed() >= LIFETIME {
            self.cached = None;
            return None;
        }
        match take {
            Some(id) if id == item.selection.id => self.cached.take().map(|c| c.selection),
            Some(_) => None,
            None => Some(item.selection.clone()),
        }
    }
}

struct Monitor {
    state: Arc<Mutex<State>>,
    events: JoinHandle<()>,
}

/// 回调只记录鼠标动作，选区读取在独立线程上执行。
#[derive(Clone)]
pub(crate) struct Listener {
    state: Arc<Mutex<State>>,
    send: mpsc::Sender<Gesture>,
    ready: mpsc::Sender<()>,
}

impl Listener {
    pub fn ready(&self) {
        let _ = self.ready.send(());
    }

    #[cfg(target_os = "linux")]
    pub fn primary_changed(&self) {
        self.state.lock().unwrap().primary_changed = true;
    }

    pub fn stopped(&self) -> bool {
        self.state.lock().unwrap().stopped
    }

    pub fn cancel(&self) {
        let mut state = self.state.lock().unwrap();
        state.invalidate();
        state.click = None;
    }

    pub fn down(&self, point: (f64, f64)) {
        let mut state = self.state.lock().unwrap();
        state.invalidate();
        state.down = Some(point);
        #[cfg(target_os = "linux")]
        {
            state.primary_changed = false;
        }
    }

    pub fn up(&self, point: (f64, f64)) {
        let Some(source) = platform::foreground() else {
            self.cancel();
            return;
        };
        let mut state = self.state.lock().unwrap();
        if let Some(gesture) = state.release(point, source, Instant::now()) {
            let _ = self.send.send(gesture);
        }
    }
}

/// 跨平台划词选区监听。
#[module]
pub struct Selection;

#[module]
impl Selection {
    /// 可重复检查权限，不重置正在进行的划词或已显示的浮标。
    pub fn start() -> bool {
        if !Pointer::accessibility_granted() || !Pointer::supported() {
            Self::stop();
            return false;
        }
        let mut monitor = MONITOR.lock().unwrap();
        if monitor.as_ref().is_some_and(|m| !m.events.is_finished()) {
            return true;
        }
        let state = Arc::new(Mutex::new(State::default()));
        let (send, receive) = mpsc::channel();
        let worker = state.clone();
        if thread::Builder::new()
            .name("vadu-selection".into())
            .spawn(move || {
                for gesture in receive {
                    capture(&worker, gesture);
                }
            })
            .is_err()
        {
            return false;
        }
        let (ready, started) = mpsc::channel();
        let listener = Listener {
            ready,
            state: state.clone(),
            send,
        };
        let Ok(events) = thread::Builder::new()
            .name("vadu-mouse".into())
            .spawn(move || {
                platform::listen(&listener);
                listener.state.lock().unwrap().stop();
            })
        else {
            return false;
        };
        // 线程创建成功不代表系统已接受事件监听。失败时让上层按原节奏重试。
        if started.recv_timeout(Duration::from_millis(250)).is_err() {
            state.lock().unwrap().stop();
            return false;
        }
        *monitor = Some(Monitor { state, events });
        true
    }

    /// 取消监听并使尚未读完的选区失效。
    pub fn stop() {
        if let Some(monitor) = MONITOR.lock().unwrap().take() {
            monitor.state.lock().unwrap().stop();
        }
    }

    /// 仅返回已有快照，不触发原生选区或鼠标查询。
    pub fn current() -> Option<TextSelection> {
        let state = MONITOR.lock().unwrap().as_ref()?.state.clone();
        state.lock().unwrap().cached.as_ref()?;
        let source = platform::foreground();
        state.lock().unwrap().snapshot(source, None)
    }

    /// 仅在对应选区仍有效时取走缓存。
    pub fn take(id: u32) -> Option<TextSelection> {
        let state = MONITOR.lock().unwrap().as_ref()?.state.clone();
        let source = platform::foreground()?;
        let item = state.lock().unwrap().snapshot(Some(source), Some(id))?;
        if read_text()? != item.text || platform::foreground() != Some(source) {
            return None;
        }
        let live = state.lock().unwrap();
        (!live.stopped && live.id == id).then_some(item)
    }

    /// 快捷键也允许键盘选区，以及松手后立即唤起、后台尚未读完的情况。
    pub fn shortcut_text() -> Option<String> {
        if let Some(monitor) = MONITOR.lock().unwrap().as_ref() {
            monitor.state.lock().unwrap().invalidate();
        }
        let source = platform::foreground()?;
        let text = read_text()?;
        (platform::foreground() == Some(source)).then_some(text)
    }
}

fn capture(state: &Mutex<State>, gesture: Gesture) {
    // 让源应用完成选区更新。新动作、切换应用、停用监听都会丢弃迟到的结果。
    thread::sleep(SETTLE.saturating_sub(gesture.time.elapsed()));
    if !state.lock().unwrap().accepts(&gesture) || platform::foreground() != Some(gesture.source) {
        return;
    }
    // X11 拖动窗口或图片时，PRIMARY 可能仍保存上一次选中的文本。
    #[cfg(target_os = "linux")]
    if !state.lock().unwrap().primary_changed {
        return;
    }
    let Some(pointer) = platform::at(gesture.point) else {
        return;
    };
    let Some(text) = read_text() else { return };
    if platform::foreground() != Some(gesture.source) {
        return;
    }
    let mut state = state.lock().unwrap();
    if state.accepts(&gesture) {
        state.cached = Some(Cached {
            source: gesture.source,
            time: gesture.time,
            selection: TextSelection {
                id: gesture.id,
                text,
                pointer,
            },
        });
    }
}

fn read_text() -> Option<String> {
    if !Pointer::accessibility_granted() {
        return None;
    }
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    let query = || {
        on_selected_text::get_selected_text_with_options(
            on_selected_text::GetTextOptions::default().without_clipboard_fallback(),
        )
        .ok()
        .map(|result| result.text)
    };
    #[cfg(target_os = "macos")]
    let text = objc2::rc::autoreleasepool(|_| query())?;
    #[cfg(target_os = "windows")]
    let text = query()?;
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let text = platform::selected_text()?;
    (!text.trim().is_empty() && !is_file_selection(&text)).then_some(text)
}

fn is_file_selection(text: &str) -> bool {
    // 调用方已排除空白选区。
    text.lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(Path::new)
        .all(|path| path.is_absolute() && path.exists())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn listener() -> Listener {
        Listener {
            state: Arc::default(),
            send: mpsc::channel().0,
            ready: mpsc::channel().0,
        }
    }

    fn cached(id: u32, time: Instant) -> Cached {
        Cached {
            source: 7,
            time,
            selection: TextSelection {
                id,
                text: "selected".into(),
                pointer: PointerPosition {
                    x: -36.0,
                    y: 140.0,
                    display_id: None,
                },
            },
        }
    }

    #[test]
    fn only_drag_or_double_click_produces_a_release() {
        let listener = listener();
        let now = Instant::now();
        let point = (85., 24.);
        listener.down(point);
        assert!(
            listener
                .state
                .lock()
                .unwrap()
                .release((86., 24.), 7, now)
                .is_none()
        );
        listener.down(point);
        let mut state = listener.state.lock().unwrap();
        assert!(
            state
                .release(point, 7, now + Duration::from_millis(250))
                .is_some()
        );
        assert!(state.release(point, 7, now).is_none());
        drop(state);
        listener.down(point);
        let gesture = listener
            .state
            .lock()
            .unwrap()
            .release((-36., 140.), 7, now)
            .unwrap();
        assert_eq!(gesture.point, (-36., 140.));
        listener.down(point);
        assert!(!listener.state.lock().unwrap().accepts(&gesture));
    }

    #[test]
    fn stopped_listener_rejects_late_results() {
        let mut state = State {
            down: Some((0., 0.)),
            ..Default::default()
        };
        let gesture = state.release((12., 24.), 7, Instant::now()).unwrap();
        assert!(state.accepts(&gesture));
        state.stop();
        assert!(!state.accepts(&gesture));
    }

    #[test]
    fn snapshots_do_not_move_and_are_consumed_once() {
        let mut state = State {
            cached: Some(cached(3, Instant::now())),
            ..Default::default()
        };
        let first = state.snapshot(Some(7), None).unwrap();
        for _ in 0..20 {
            let next = state.snapshot(Some(7), None).unwrap();
            assert_eq!(next.pointer, first.pointer);
            assert_eq!(next.id, first.id);
        }
        assert!(state.snapshot(Some(7), Some(2)).is_none());
        assert!(state.snapshot(Some(7), Some(3)).is_some());
        assert!(state.snapshot(Some(7), None).is_none());
    }

    #[test]
    fn cancel_expiry_and_app_switch_invalidate_the_selection() {
        let listener = listener();
        listener.state.lock().unwrap().cached = Some(cached(3, Instant::now()));
        listener.cancel();
        let mut state = listener.state.lock().unwrap();
        assert!(state.cached.is_none());
        state.cached = Some(cached(4, Instant::now() - LIFETIME));
        assert!(state.snapshot(Some(7), None).is_none());
        state.cached = Some(cached(5, Instant::now()));
        assert!(state.snapshot(Some(9), Some(5)).is_none());
        assert!(state.cached.is_none());
    }
}
