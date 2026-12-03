use nsh_core::prelude::*;

mod selection;
use selection::Selection;

/// 屏幕坐标中的鼠标位置，单位为点。
#[derive(Debug, Clone, PartialEq, JsObject)]
pub struct PointerPosition {
    /// 屏幕坐标 x。
    pub x: f64,
    /// 屏幕坐标 y。
    pub y: f64,
}

/// 系统鼠标位置，以及 macOS 读取它所需的辅助功能权限。
#[module]
pub struct Pointer;

#[module]
impl Pointer {
    /// 当前鼠标位置；未授权或平台不支持时为 null。
    pub fn position() -> Option<PointerPosition> {
        #[cfg(target_os = "macos")]
        {
            if !Self::accessibility_granted() {
                return None;
            }
            use device_query::DeviceQuery;
            // macOS 的 DeviceState 是无状态值；checked_new 会再检查权限并可能弹系统提示。
            let coords = device_query::DeviceState.get_mouse().coords;
            (coords != readmouse::UNAVAILABLE_COORDS).then(|| PointerPosition {
                x: f64::from(coords.0),
                y: f64::from(coords.1),
            })
        }
        #[cfg(not(target_os = "macos"))]
        {
            None
        }
    }

    /// macOS 辅助功能权限是否已授予；其他平台恒为 true。
    pub fn accessibility_granted() -> bool {
        #[cfg(target_os = "macos")]
        {
            macos_accessibility_client::accessibility::application_is_trusted()
        }
        #[cfg(not(target_os = "macos"))]
        {
            true
        }
    }

    /// 请求 macOS 辅助功能权限；其他平台直接返回 true。
    pub fn request_accessibility() -> bool {
        #[cfg(target_os = "macos")]
        {
            macos_accessibility_client::accessibility::application_is_trusted_with_prompt()
        }
        #[cfg(not(target_os = "macos"))]
        {
            true
        }
    }
}

#[native_module("vadu-pointer")]
fn native(registry: &mut Registry) {
    registry.module::<Pointer>();
    registry.module::<Selection>();
}
