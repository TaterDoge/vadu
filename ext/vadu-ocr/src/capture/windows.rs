use super::{CaptureError, DisplayInfo};
use nsh_core::desktop::{Display, DisplayId};

// 与 NSH Windows 和 vadu-pointer 使用同一个接口路径，避免按分辨率或枚举顺序猜屏幕。
#[cfg(target_os = "windows")]
pub(super) fn monitor_id(monitor: &xcap::Monitor) -> Result<DisplayId, CaptureError> {
    use windows_sys::Win32::{
        Graphics::Gdi::{DISPLAY_DEVICEW, EnumDisplayDevicesW},
        UI::WindowsAndMessaging::EDD_GET_DEVICE_INTERFACE_NAME,
    };
    let name = monitor.name().map_err(|_| CaptureError::DisplayMismatch)?;
    let wide: Vec<u16> = name.encode_utf16().chain([0]).collect();
    let mut device = DISPLAY_DEVICEW {
        cb: size_of::<DISPLAY_DEVICEW>() as u32,
        ..Default::default()
    };
    // wide 在调用期间保留结尾的 NUL，device 的 cb 与实际缓冲区一致。
    let found = unsafe {
        EnumDisplayDevicesW(wide.as_ptr(), 0, &mut device, EDD_GET_DEVICE_INTERFACE_NAME)
    };
    let stable = if found != 0 && device.DeviceID[0] != 0 {
        let end = device
            .DeviceID
            .iter()
            .position(|&c| c == 0)
            .unwrap_or(device.DeviceID.len());
        String::from_utf16_lossy(&device.DeviceID[..end])
    } else {
        name
    };
    Ok(DisplayId::from_name(stable.as_bytes()))
}

// 混合 DPI 时，NSH 按相邻关系布置屏幕。只用实际像素验证尺寸，原点直接取自窗口布局。
pub(super) fn take_display(
    layout: &mut Vec<Display>,
    id: DisplayId,
    pixels: (u32, u32),
) -> Result<DisplayInfo, CaptureError> {
    let index = layout
        .iter()
        .position(|d| d.id == id)
        .ok_or(CaptureError::DisplayMismatch)?;
    let display = layout.swap_remove(index);
    let scale = f64::from(display.scale_factor);
    let width = f64::from(display.bounds.size.width.0);
    let height = f64::from(display.bounds.size.height.0);
    if !(scale.is_finite()
        && scale > 0.0
        && (width * scale).round() == f64::from(pixels.0)
        && (height * scale).round() == f64::from(pixels.1))
    {
        return Err(CaptureError::DisplayMismatch);
    }
    Ok(DisplayInfo {
        x: f64::from(display.bounds.origin.x.0),
        y: f64::from(display.bounds.origin.y.0),
        width,
        height,
        scale,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::capture::{ScreenRegion, plan_capture};

    fn screen(id: u64, x: f32, y: f32, scale: f32) -> Display {
        let mut d = Display::default();
        d.id = DisplayId(id);
        d.bounds.origin.x.0 = x;
        d.bounds.origin.y.0 = y;
        d.bounds.size.width.0 = 1920.0 / scale;
        d.bounds.size.height.0 = 1080.0 / scale;
        d.scale_factor = scale;
        d
    }

    #[test]
    fn windows_dpi_maps_points_to_original_pixels() {
        for scale in [1.0, 1.25, 1.5, 1.75, 2.0] {
            let mut screens = vec![screen(1, 0.0, 0.0, scale)];
            let display = take_display(&mut screens, DisplayId(1), (1920, 1080)).unwrap();
            let region = ScreenRegion {
                x: 80.0,
                y: 120.0,
                width: 200.0,
                height: 100.0,
            };
            let plan = plan_capture(region, &[display]).unwrap();
            assert_eq!(plan.width, (200.0 * scale) as u32);
            assert_eq!(plan.height, (100.0 * scale) as u32);
            if scale == 1.5 {
                assert_eq!(
                    plan.pieces[0].source_rect(&display, (1920, 1080)),
                    (120, 180, 300, 150)
                );
            }
        }
    }

    #[test]
    fn reversed_equal_monitors_keep_mixed_dpi_origins_and_crop_offsets() {
        let mut screens = vec![screen(1, 0.0, 0.0, 1.5), screen(2, -1536.0, -80.0, 1.25)];
        let left = take_display(&mut screens, DisplayId(2), (1920, 1080)).unwrap();
        let right = take_display(&mut screens, DisplayId(1), (1920, 1080)).unwrap();
        let region = ScreenRegion {
            x: -80.0,
            y: 40.0,
            width: 160.0,
            height: 80.0,
        };
        let plan = plan_capture(region, &[left, right]).unwrap();
        assert_eq!((plan.width, plan.height), (240, 120));
        assert_eq!(
            plan.pieces[0].source_rect(&left, (1920, 1080)),
            (1820, 150, 100, 100)
        );
        assert_eq!(
            plan.pieces[1].source_rect(&right, (1920, 1080)),
            (0, 60, 120, 120)
        );
        assert_eq!(plan.pieces[1].target_x, 120);
        assert!(screens.is_empty());
    }

    #[test]
    fn stale_display_ids_and_changed_resolution_fail_explicitly() {
        let mut screens = vec![screen(1, 0.0, 0.0, 1.25)];
        assert_eq!(
            take_display(&mut screens, DisplayId(2), (1920, 1080)),
            Err(CaptureError::DisplayMismatch)
        );
        assert_eq!(
            take_display(&mut screens, DisplayId(1), (2560, 1440)),
            Err(CaptureError::DisplayMismatch)
        );
    }
}
