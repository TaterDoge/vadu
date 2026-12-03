mod ax;

use std::ffi::c_void;
use std::ptr::NonNull;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use dispatch2::{DispatchQueue, DispatchRetained, DispatchTime};
use objc2::rc::autoreleasepool;
use objc2_app_kit::NSWorkspace;
use objc2_core_foundation::{CFMachPort, CFRunLoop, CFRunLoopRunResult, kCFRunLoopDefaultMode};
use objc2_core_graphics::{
    CGEvent, CGEventField, CGEventTapLocation, CGEventTapOptions, CGEventTapPlacement,
    CGEventTapProxy, CGEventType,
};

use super::{PointerPosition, TextSelection};
use crate::Pointer;

const LIFETIME: Duration = Duration::from_secs(5);
static MONITOR: Mutex<Option<Monitor>> = Mutex::new(None);
static NEXT_ID: AtomicU32 = AtomicU32::new(1);
static AX_QUEUE: LazyLock<DispatchRetained<DispatchQueue>> =
    LazyLock::new(|| DispatchQueue::new("vadu.selection.ax", None));

struct Monitor {
    state: Arc<Mutex<State>>,
    thread: JoinHandle<()>,
}

#[derive(Default)]
struct State {
    stopped: bool,
    generation: u32,
    press: Option<PointerPosition>,
    cached: Option<Cached>,
}

impl State {
    fn invalidate(&mut self) {
        self.generation = NEXT_ID.fetch_add(1, Ordering::Relaxed);
        self.press = None;
        self.cached = None;
    }
}

struct Cached {
    pid: i32,
    time: Instant,
    selection: TextSelection,
}

pub fn start() -> bool {
    if !Pointer::accessibility_granted() {
        stop();
        return false;
    }
    let mut monitor = MONITOR.lock().unwrap();
    if monitor.as_ref().is_some_and(|m| !m.thread.is_finished()) {
        return true;
    }
    if let Some(previous) = monitor.take() {
        previous.state.lock().unwrap().stopped = true;
    }
    let state = Arc::new(Mutex::new(State::default()));
    let events = state.clone();
    let Ok(thread) = thread::Builder::new()
        .name("vadu-selection".into())
        .spawn(move || {
            listen(&events);
            let mut state = events.lock().unwrap();
            state.stopped = true;
            state.invalidate();
        })
    else {
        return false;
    };
    *monitor = Some(Monitor { state, thread });
    true
}

pub fn stop() {
    if let Some(monitor) = MONITOR.lock().unwrap().take() {
        let mut state = monitor.state.lock().unwrap();
        state.stopped = true;
        state.invalidate();
    }
}

pub fn snapshot(take: Option<u32>) -> Option<TextSelection> {
    let state = MONITOR.lock().unwrap().as_ref()?.state.clone();
    state.lock().unwrap().cached.as_ref()?;
    let pid = frontmost_pid();
    let authorized = take.is_none() || Pointer::accessibility_granted();
    let mut state = state.lock().unwrap();
    let cached = state.cached.as_ref()?;
    if !authorized || Some(cached.pid) != pid || cached.time.elapsed() >= LIFETIME {
        state.cached = None;
        return None;
    }
    match take {
        Some(id) if cached.selection.id == id => state.cached.take().map(|cached| cached.selection),
        Some(_) => None,
        None => Some(cached.selection.clone()),
    }
}

fn frontmost_pid() -> Option<i32> {
    autoreleasepool(|_| {
        NSWorkspace::sharedWorkspace()
            .frontmostApplication()
            .map(|app| app.processIdentifier())
    })
}

fn listen(state: &Arc<Mutex<State>>) -> Option<()> {
    let mask = [
        CGEventType::LeftMouseDown,
        CGEventType::LeftMouseUp,
        CGEventType::RightMouseDown,
        CGEventType::OtherMouseDown,
        CGEventType::ScrollWheel,
    ]
    .into_iter()
    .fold(0, |mask, event| mask | (1 << event.0));
    // 回调只在本线程的 run loop 上触发，移除 source 后才释放 state。
    let tap = unsafe {
        CGEvent::tap_create(
            CGEventTapLocation::AnnotatedSessionEventTap,
            CGEventTapPlacement::HeadInsertEventTap,
            CGEventTapOptions::ListenOnly,
            mask,
            Some(on_event),
            std::ptr::from_ref(state).cast_mut().cast(),
        )
    }?;
    let run_loop = CFRunLoop::current()?;
    let source = CFMachPort::new_run_loop_source(None, Some(&tap), 0)?;
    let mode = unsafe { kCFRunLoopDefaultMode };
    run_loop.add_source(Some(&source), mode);
    while !state.lock().unwrap().stopped {
        if !CGEvent::tap_is_enabled(&tap) {
            CGEvent::tap_enable(&tap, true);
        }
        // 定时检查 stop，关闭功能时 JS 不等待线程退出。
        match CFRunLoop::run_in_mode(mode, 0.2, true) {
            CFRunLoopRunResult::Finished | CFRunLoopRunResult::Stopped => break,
            _ => (),
        }
    }
    CGEvent::tap_enable(&tap, false);
    run_loop.remove_source(Some(&source), mode);
    tap.invalidate();
    Some(())
}

unsafe extern "C-unwind" fn on_event(
    _: CGEventTapProxy,
    kind: CGEventType,
    event: NonNull<CGEvent>,
    context: *mut c_void,
) -> *mut CGEvent {
    // listen 持有 state，事件只在实际鼠标事件分支读取。
    let state = unsafe { &*context.cast::<Arc<Mutex<State>>>() };
    if kind == CGEventType::TapDisabledByTimeout || kind == CGEventType::TapDisabledByUserInput {
        state.lock().unwrap().invalidate();
    } else {
        handle_mouse(state, kind, unsafe { event.as_ref() });
    }
    event.as_ptr()
}

fn handle_mouse(state: &Arc<Mutex<State>>, kind: CGEventType, event: &CGEvent) {
    let pid =
        CGEvent::integer_value_field(Some(event), CGEventField::EventTargetUnixProcessID) as i32;
    let at = CGEvent::location(Some(event));
    let pointer = PointerPosition { x: at.x, y: at.y };
    let mut live = state.lock().unwrap();
    if live.stopped {
        return;
    }
    if pid == std::process::id() as i32 {
        // 点击非激活浮标时保留它所代表的选区。
        live.press = None;
        return;
    }
    if kind != CGEventType::LeftMouseUp {
        live.invalidate();
        if kind == CGEventType::LeftMouseDown {
            live.press = Some(pointer);
        }
        return;
    }
    let Some(down) = live.press.take() else {
        return;
    };
    let clicks = CGEvent::integer_value_field(Some(event), CGEventField::MouseEventClickState);
    if clicks < 2 && (down.x - pointer.x).powi(2) + (down.y - pointer.y).powi(2) < 9.0 {
        return;
    }
    let id = live.generation;
    drop(live);
    let time = Instant::now();
    let state = state.clone();
    // 等源应用完成选区更新，跨进程 AX 调用留在独立队列。
    let _ = AX_QUEUE.after(DispatchTime::NOW.time(50_000_000), move || {
        let valid = |live: &State| !live.stopped && live.generation == id;
        if !valid(&state.lock().unwrap()) || time.elapsed() >= LIFETIME {
            return;
        }
        let Some(frontmost) = frontmost_pid() else {
            return;
        };
        if frontmost <= 0 || frontmost == std::process::id() as i32 || (pid > 0 && pid != frontmost)
        {
            return;
        }
        let Some(selection) = ax::read(frontmost, id, pointer) else {
            return;
        };
        if frontmost_pid() != Some(frontmost) || time.elapsed() >= LIFETIME {
            return;
        }
        let mut live = state.lock().unwrap();
        if valid(&live) {
            live.cached = Some(Cached {
                pid: frontmost,
                time,
                selection,
            });
        }
    });
}
