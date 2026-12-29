use std::cell::OnceCell;
use std::ptr::{null, null_mut};

use nsh_core::desktop::DisplayId;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM},
    Graphics::Gdi::{
        DISPLAY_DEVICEW, EnumDisplayDevicesW, GetMonitorInfoW, MONITOR_DEFAULTTONULL,
        MONITORINFOEXW, MonitorFromPoint,
    },
    UI::WindowsAndMessaging::*,
};

use super::{PointerPosition, selection::Listener};

pub fn supported() -> bool {
    true
}

pub fn position() -> Option<PointerPosition> {
    let mut point = POINT::default();
    if unsafe { GetCursorPos(&mut point) } == 0 {
        return None;
    }
    at((point.x.into(), point.y.into()))
}

fn text(units: &[u16]) -> String {
    let end = units.iter().position(|c| *c == 0).unwrap_or(units.len());
    String::from_utf16_lossy(&units[..end])
}

pub fn at((x, y): (f64, f64)) -> Option<PointerPosition> {
    // 与 NSH Screens::read 使用同一个设备接口路径。混合 DPI 下必须先减去
    // 本屏物理原点，再由调用方按 displays() 的缩放和逻辑原点换算。
    let point = POINT {
        x: x as i32,
        y: y as i32,
    };
    let mut info = MONITORINFOEXW::default();
    info.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
    let mut device = DISPLAY_DEVICEW {
        cb: size_of::<DISPLAY_DEVICEW>() as u32,
        ..Default::default()
    };
    let name = unsafe {
        let screen = MonitorFromPoint(point, MONITOR_DEFAULTTONULL);
        if screen.is_null() || GetMonitorInfoW(screen, &mut info.monitorInfo) == 0 {
            return None;
        }
        if EnumDisplayDevicesW(
            info.szDevice.as_ptr(),
            0,
            &mut device,
            EDD_GET_DEVICE_INTERFACE_NAME,
        ) != 0
            && device.DeviceID[0] != 0
        {
            text(&device.DeviceID)
        } else {
            text(&info.szDevice)
        }
    };
    let id = DisplayId::from_name(name.as_bytes());
    Some(PointerPosition {
        x: x - f64::from(info.monitorInfo.rcMonitor.left),
        y: y - f64::from(info.monitorInfo.rcMonitor.top),
        display_id: Some(format!("{:016x}", id.0)),
    })
}

fn pid(window: HWND) -> u32 {
    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(window, &mut pid) };
    pid
}

pub fn foreground() -> Option<u32> {
    let pid = pid(unsafe { GetForegroundWindow() });
    (pid != 0 && pid != std::process::id()).then_some(pid)
}

thread_local! {
    // WH_MOUSE_LL 在安装它的线程执行回调，每次启用都有独立的消息循环。
    static LISTENER: OnceCell<Listener> = const { OnceCell::new() };
}

unsafe extern "system" fn mouse(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    let kind = wparam as u32;
    if code == HC_ACTION as i32
        && matches!(
            kind,
            WM_LBUTTONDOWN
                | WM_LBUTTONUP
                | WM_RBUTTONDOWN
                | WM_MBUTTONDOWN
                | WM_MOUSEWHEEL
                | WM_MOUSEHWHEEL
        )
    {
        // HC_ACTION 时 lparam 由系统提供，回调返回后不再访问。
        let point = unsafe { (*(lparam as *const MSLLHOOKSTRUCT)).pt };
        if pid(unsafe { WindowFromPoint(point) }) != std::process::id() {
            LISTENER.with(|slot| {
                let Some(listener) = slot.get() else { return };
                let point = (point.x.into(), point.y.into());
                match kind {
                    WM_LBUTTONDOWN => listener.down(point),
                    WM_LBUTTONUP => listener.up(point),
                    _ => listener.cancel(),
                }
            });
        }
    }
    unsafe { CallNextHookEx(null_mut(), code, wparam, lparam) }
}

pub fn listen(listener: &Listener) -> Option<()> {
    LISTENER.with(|slot| slot.set(listener.clone())).ok()?;
    unsafe {
        let hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse), null_mut(), 0);
        if hook.is_null() {
            return None;
        }
        listener.ready();
        let mut message = MSG::default();
        while !listener.stopped() {
            MsgWaitForMultipleObjects(0, null(), 0, 200, QS_ALLINPUT);
            while PeekMessageW(&mut message, null_mut(), 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
        UnhookWindowsHookEx(hook);
    }
    Some(())
}
