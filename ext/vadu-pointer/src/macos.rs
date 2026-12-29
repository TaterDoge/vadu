use std::ffi::c_void;
use std::ptr::NonNull;

use objc2::rc::autoreleasepool;
use objc2_app_kit::NSWorkspace;
use objc2_core_foundation::{CFMachPort, CFRunLoop, CFRunLoopRunResult, kCFRunLoopDefaultMode};
use objc2_core_graphics::{
    CGEvent, CGEventField, CGEventTapLocation, CGEventTapOptions, CGEventTapPlacement,
    CGEventTapProxy, CGEventType,
};

use super::{PointerPosition, selection::Listener};

pub fn supported() -> bool {
    true
}

pub fn position() -> Option<PointerPosition> {
    let event = CGEvent::new(None)?;
    let point = CGEvent::location(Some(&event));
    at((point.x, point.y))
}

pub fn at((x, y): (f64, f64)) -> Option<PointerPosition> {
    Some(PointerPosition {
        x,
        y,
        display_id: None,
    })
}

pub fn foreground() -> Option<u32> {
    autoreleasepool(|_| {
        let pid = NSWorkspace::sharedWorkspace()
            .frontmostApplication()?
            .processIdentifier();
        (pid > 0 && pid as u32 != std::process::id()).then_some(pid as u32)
    })
}

pub fn listen(state: &Listener) -> Option<()> {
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
    state.ready();
    while !state.stopped() {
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
    let state = unsafe { &*context.cast::<Listener>() };
    if kind == CGEventType::TapDisabledByTimeout || kind == CGEventType::TapDisabledByUserInput {
        state.cancel();
    } else {
        handle_mouse(state, kind, unsafe { event.as_ref() });
    }
    event.as_ptr()
}

fn handle_mouse(listener: &Listener, kind: CGEventType, event: &CGEvent) {
    let pid = CGEvent::integer_value_field(Some(event), CGEventField::EventTargetUnixProcessID);
    // 点击非激活浮标时保留它所代表的选区。
    if pid == i64::from(std::process::id()) {
        return;
    }
    let point = CGEvent::location(Some(event));
    if kind == CGEventType::LeftMouseDown {
        listener.down((point.x, point.y));
    } else if kind == CGEventType::LeftMouseUp {
        listener.up((point.x, point.y));
    } else {
        listener.cancel();
    }
}
