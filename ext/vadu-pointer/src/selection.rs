use nsh_core::prelude::*;

use super::PointerPosition;

#[cfg(target_os = "macos")]
mod macos;

/// 屏幕坐标中选区末尾的字符矩形，单位为点。
#[derive(Clone, JsObject)]
pub struct SelectionBounds {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// 本次选中的文本、松开鼠标的位置和可选的字符矩形。
#[derive(Clone, JsObject)]
pub struct TextSelection {
    pub id: u32,
    pub text: String,
    pub pointer: PointerPosition,
    pub bounds: Option<SelectionBounds>,
}

/// macOS 划词选区。
#[module]
pub struct Selection;

#[module]
impl Selection {
    /// 在已有辅助功能授权时启动监听。重复启动不累加监听。
    pub fn start() -> bool {
        #[cfg(target_os = "macos")]
        return macos::start();
        #[cfg(not(target_os = "macos"))]
        false
    }

    /// 停止监听并清空选区。
    pub fn stop() {
        #[cfg(target_os = "macos")]
        macos::stop();
    }

    /// 读取尚有效的选区缓存，不向其他应用发起辅助功能查询。
    pub fn current() -> Option<TextSelection> {
        #[cfg(target_os = "macos")]
        return macos::snapshot(None);
        #[cfg(not(target_os = "macos"))]
        None
    }

    /// 仅在对应选区仍有效时取走缓存。
    pub fn take(id: u32) -> Option<TextSelection> {
        #[cfg(target_os = "macos")]
        return macos::snapshot(Some(id));
        #[cfg(not(target_os = "macos"))]
        {
            let _ = id;
            None
        }
    }
}
