use std::{env, time::Duration};

use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::io::retry_on_intr;
use x11rb::{
    connection::Connection,
    properties::WmHints,
    protocol::{
        Event, xfixes,
        xinput::{self, Device, XIEventMask},
        xproto::{Atom, AtomEnum, ConfigureWindowAux, ConnectionExt, GetPropertyReply, Window},
    },
    rust_connection::RustConnection,
};

use super::{PointerPosition, selection::Listener};

x11rb::atom_manager! {
    Atoms: AtomsCookie {
        _NET_ACTIVE_WINDOW,
        _NET_CLIENT_LIST,
        _NET_WM_NAME,
        _NET_WM_PID,
    }
}

struct Desktop {
    conn: RustConnection,
    root: Window,
    atoms: Atoms,
}

impl Desktop {
    fn open() -> Option<Self> {
        // Wayland 下通常也有 XWayland 的 DISPLAY，不能将它当作全局桌面。
        if env::var_os("DISPLAY").is_none_or(|v| v.is_empty())
            || env::var_os("WAYLAND_DISPLAY").is_some_and(|v| !v.is_empty())
            || env::var("XDG_SESSION_TYPE").as_deref() == Ok("wayland")
        {
            return None;
        }
        let (conn, index) = x11rb::connect(None).ok()?;
        let root = conn.setup().roots.get(index)?.root;
        let atoms = Atoms::new(&conn).ok()?.reply().ok()?;
        Some(Self { conn, root, atoms })
    }

    fn property(&self, window: Window, key: Atom) -> Option<GetPropertyReply> {
        self.conn
            .get_property(false, window, key, AtomEnum::ANY, 0, 4096)
            .ok()?
            .reply()
            .ok()
    }

    fn ours(&self, window: Window) -> bool {
        self.property(window, self.atoms._NET_WM_PID)
            .and_then(|p| p.value32()?.next())
            == Some(std::process::id())
    }

    fn pointer(&self) -> Option<((f64, f64), Window)> {
        let p = self.conn.query_pointer(self.root).ok()?.reply().ok()?;
        p.same_screen
            .then_some(((p.root_x.into(), p.root_y.into()), p.child))
    }

    fn over_app(&self, mut window: Window) -> bool {
        // 窗口管理器可能在 GTK 窗口外套一层装饰窗口。
        for _ in 0..3 {
            if window == 0 {
                break;
            }
            if self.ours(window) {
                return true;
            }
            let Some(child) = self
                .conn
                .query_pointer(window)
                .ok()
                .and_then(|p| p.reply().ok())
            else {
                break;
            };
            window = child.child;
        }
        false
    }
}

thread_local! {
    static DESKTOP: Option<Desktop> = Desktop::open();
}

pub fn supported() -> bool {
    DESKTOP.with(Option::is_some)
}

pub fn position() -> Option<PointerPosition> {
    DESKTOP.with(|d| at(d.as_ref()?.pointer()?.0))
}

pub fn at((x, y): (f64, f64)) -> Option<PointerPosition> {
    Some(PointerPosition {
        x,
        y,
        display_id: None,
    })
}

pub fn foreground() -> Option<u32> {
    DESKTOP.with(|d| {
        let d = d.as_ref()?;
        let window = d
            .property(d.root, d.atoms._NET_ACTIVE_WINDOW)?
            .value32()?
            .next()?;
        (window != 0 && !d.ours(window)).then_some(window)
    })
}

pub fn selected_text() -> Option<String> {
    // 只读划选产生的 PRIMARY，不读写系统 CLIPBOARD，也不模拟 Ctrl+C。
    let clipboard = x11_clipboard::Clipboard::new().ok()?;
    let atoms = &clipboard.getter.atoms;
    let bytes = clipboard
        .load(
            atoms.primary,
            atoms.utf8_string,
            atoms.property,
            Duration::from_millis(100),
        )
        .ok()?;
    Some(
        String::from_utf8(bytes)
            .ok()?
            .trim_end_matches('\0')
            .to_owned(),
    )
}

pub fn listen(listener: &Listener) -> Option<()> {
    let d = Desktop::open()?;
    let c = &d.conn;
    xinput::xi_query_version(c, 2, 1).ok()?.reply().ok()?;
    let mask = xinput::EventMask {
        deviceid: Device::ALL_MASTER.into(),
        mask: vec![XIEventMask::RAW_BUTTON_PRESS | XIEventMask::RAW_BUTTON_RELEASE],
    };
    xinput::xi_select_events(c, d.root, &[mask])
        .ok()?
        .check()
        .ok()?;
    xfixes::query_version(c, 5, 0).ok()?.reply().ok()?;
    xfixes::select_selection_input(
        c,
        d.root,
        AtomEnum::PRIMARY.into(),
        xfixes::SelectionEventMask::SET_SELECTION_OWNER,
    )
    .ok()?
    .check()
    .ok()?;
    listener.ready();
    let timeout = Timespec {
        tv_sec: 0,
        tv_nsec: 200_000_000,
    };
    while !listener.stopped() {
        let Some(event) = c.poll_for_event().ok()? else {
            let mut fds = [PollFd::new(c.stream(), PollFlags::IN)];
            retry_on_intr(|| poll(&mut fds, Some(&timeout))).ok()?;
            continue;
        };
        let press = match event {
            Event::XfixesSelectionNotify(e) if e.owner != 0 => {
                listener.primary_changed();
                continue;
            }
            Event::XinputRawButtonPress(e) if e.detail == 1 => true,
            Event::XinputRawButtonRelease(e) if e.detail == 1 => false,
            Event::XinputRawButtonPress(_) => {
                listener.cancel();
                continue;
            }
            _ => continue,
        };
        let Some((point, window)) = d.pointer() else {
            listener.cancel();
            continue;
        };
        if d.over_app(window) {
            continue;
        }
        if press {
            listener.down(point);
        } else {
            listener.up(point);
        }
    }
    Some(())
}

/// NSH 的 GTK 4 宿主忽略 defaultPosition 和 setBounds 的 origin。
/// 只移动当前进程创建的两个无边框窗口，窗口尚未映射时由调用方重试。
pub fn move_panel(icon: bool, x: i32, y: i32) -> Option<()> {
    DESKTOP.with(|d| {
        let d = d.as_ref()?;
        let title = if icon { "划词翻译" } else { "vadu 翻译" };
        let clients = d.property(d.root, d.atoms._NET_CLIENT_LIST)?;
        let panel = clients.value32()?.find(|&w| {
            d.ours(w)
                && d.property(w, d.atoms._NET_WM_NAME)
                    .is_some_and(|p| p.value == title.as_bytes())
        })?;
        if icon {
            // GTK 4 宿主忽略 focusable=false，避免点击时夺走原应用的选区。
            let mut hints = WmHints::get(&d.conn, panel)
                .ok()?
                .reply()
                .ok()?
                .unwrap_or_default();
            hints.input = Some(false);
            hints.set(&d.conn, panel).ok()?.check().ok()?;
        }
        d.conn
            .configure_window(panel, &ConfigureWindowAux::new().x(x).y(y))
            .ok()?
            .check()
            .ok()
    })
}
