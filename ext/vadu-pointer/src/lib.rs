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

/// macOS 程序坞图标。
#[module]
pub struct Dock;

#[module]
impl Dock {
    /// 直接采用包内透明图像，避免系统对静态应用图标添加底板。
    pub async fn use_bundle_icon() -> bool {
        #[cfg(target_os = "macos")]
        {
            use objc2::AnyThread;
            use objc2_app_kit::{NSApplication, NSImage};
            use objc2_foundation::{NSBundle, ns_string};
            unsafe extern "C" {
                static NSApp: *mut NSApplication;
            }
            if unsafe { NSApp.is_null() } {
                return false;
            }
            dispatch2::run_on_main(|mtm| {
                let Some(path) = NSBundle::mainBundle()
                    .pathForResource_ofType(Some(ns_string!("AppIcon")), Some(ns_string!("icns")))
                else {
                    return false;
                };
                let Some(image) = NSImage::initWithContentsOfFile(NSImage::alloc(), &path) else {
                    return false;
                };
                // 图像来自当前应用的资源，AppKit 仅在主线程更新图标。
                unsafe {
                    NSApplication::sharedApplication(mtm).setApplicationIconImage(Some(&image))
                };
                true
            })
        }
        #[cfg(not(target_os = "macos"))]
        {
            false
        }
    }

    /// 切换应用激活策略，返回系统是否接受变更。
    pub async fn set_visible(visible: bool) -> bool {
        #[cfg(target_os = "macos")]
        {
            use objc2_app_kit::{
                NSApplication, NSApplicationActivationOptions,
                NSApplicationActivationPolicy as Policy, NSRunningApplication,
            };
            unsafe extern "C" {
                static NSApp: *mut NSApplication;
            }
            // 无界面进程没有 AppKit 主事件循环；只检查全局指针，实例访问留在主线程。
            if unsafe { NSApp.is_null() } {
                return false;
            }
            dispatch2::run_on_main(move |mtm| {
                let app = NSApplication::sharedApplication(mtm);
                let policy = if visible {
                    Policy::Regular
                } else {
                    Policy::Accessory
                };
                if app.activationPolicy() == policy {
                    return true;
                }
                let restore_focus = !visible && app.isActive() && app.keyWindow().is_some();
                if !app.setActivationPolicy(policy) {
                    return false;
                }
                // 切到 Accessory 会让出前台。只在原有窗口持有焦点时请求恢复，避免静默启动抢焦点。
                if restore_focus {
                    #[allow(deprecated)]
                    NSRunningApplication::currentApplication().activateWithOptions(
                        NSApplicationActivationOptions::ActivateIgnoringOtherApps,
                    );
                }
                true
            })
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = visible;
            false
        }
    }
}

#[native_module("vadu-pointer")]
fn native(registry: &mut Registry) {
    registry.module::<Dock>();
    registry.module::<Pointer>();
    registry.module::<Selection>();
}
