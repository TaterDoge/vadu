use std::io::{self, Write};

use base64::{Engine as _, engine::general_purpose::STANDARD};
use image::{
    ExtendedColorType, ImageEncoder, RgbaImage,
    codecs::png::{CompressionType, FilterType, PngEncoder},
    imageops,
};
use nsh_core::prelude::*;

mod plan;
#[cfg(any(target_os = "windows", test))]
mod windows;

use super::sensitive::{SensitiveBytes, SensitiveRgbaImage};
use plan::{CapturePlan, plan_capture};

const MAX_CAPTURE_PIXELS: u64 = 40_000_000;
const MAX_CAPTURE_PNG_BYTES: usize = 32 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CaptureError {
    InvalidRegion,
    OutOfBounds,
    TooLarge,
    PermissionDenied,
    DisplayMismatch,
    Failed,
}

#[derive(Debug, Clone, Copy, PartialEq, JsObject)]
pub struct ScreenRegion {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// 冻结画面的显示器布局，预览按数组下标单独读取。
#[derive(Debug, Clone, PartialEq, JsObject)]
pub struct FrozenDisplay {
    pub scale: f64,
    pub x: f64,
    pub y: f64,
    pub point_width: f64,
    pub point_height: f64,
}

#[derive(Debug, Clone, PartialEq, JsObject)]
pub struct FrozenCapture {
    pub id: String,
    pub displays: Vec<FrozenDisplay>,
}

/// 原生侧保留的冻结像素；裁切和预览读取结束后释放并清零。
#[derive(Default)]
pub(crate) struct FrozenSnapshot {
    displays: Vec<DisplayInfo>,
    images: Vec<SensitiveRgbaImage>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct DisplayInfo {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    scale: f64,
}

struct BoundedWriter<'a> {
    bytes: &'a mut Vec<u8>,
    limit: usize,
    exceeded_limit: &'a mut bool,
}

impl Write for BoundedWriter<'_> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        if bytes.is_empty() {
            return Ok(0);
        }
        if self.bytes.len().saturating_add(bytes.len()) > self.limit {
            *self.exceeded_limit = true;
            return Err(io::Error::new(
                io::ErrorKind::WriteZero,
                "PNG exceeds capture size limit",
            ));
        }
        self.bytes.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

fn compose_images(
    plan: &CapturePlan,
    displays: &[DisplayInfo],
    images: &[SensitiveRgbaImage],
) -> SensitiveRgbaImage {
    let mut output = SensitiveRgbaImage::new(RgbaImage::new(plan.width, plan.height));
    for piece in &plan.pieces {
        let source = images[piece.display_index].image();
        let display = &displays[piece.display_index];
        let (source_left, source_top, source_width, source_height) =
            piece.source_rect(display, source.dimensions());
        let cropped =
            imageops::crop_imm(source, source_left, source_top, source_width, source_height);
        let x = i64::from(piece.target_x);
        let y = i64::from(piece.target_y);
        if (source_width, source_height) == (piece.target_width, piece.target_height) {
            imageops::replace(output.image_mut(), &*cropped, x, y);
            continue;
        }
        let resized = SensitiveRgbaImage::new(imageops::resize(
            &*cropped,
            piece.target_width,
            piece.target_height,
            imageops::FilterType::Lanczos3,
        ));
        imageops::replace(output.image_mut(), resized.image(), x, y);
    }
    output
}

pub(crate) fn screen_recording_granted() -> bool {
    #[cfg(target_os = "macos")]
    {
        objc2_core_graphics::CGPreflightScreenCaptureAccess()
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

fn encode_png(image: &SensitiveRgbaImage) -> Result<SensitiveBytes, CaptureError> {
    let (width, height) = image.image().dimensions();
    let mut png = SensitiveBytes::new(Vec::new());
    let mut exceeded_limit = false;
    let encoded = PngEncoder::new_with_quality(
        BoundedWriter {
            bytes: png.as_mut_vec(),
            limit: MAX_CAPTURE_PNG_BYTES,
            exceeded_limit: &mut exceeded_limit,
        },
        CompressionType::Fast,
        FilterType::Up,
    )
    .write_image(
        image.image().as_raw(),
        width,
        height,
        ExtendedColorType::Rgba8,
    );
    if exceeded_limit {
        return Err(CaptureError::TooLarge);
    }
    encoded.map_err(|_| CaptureError::Failed)?;
    Ok(png)
}

fn check_image_size(width: u32, height: u32) -> Result<(), CaptureError> {
    if width == 0 || height == 0 {
        return Err(CaptureError::Failed);
    }
    if u64::from(width) * u64::from(height) > MAX_CAPTURE_PIXELS {
        return Err(CaptureError::TooLarge);
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn freeze_hdr(image: xcap::HdrImage) -> Result<SensitiveRgbaImage, CaptureError> {
    // 框选与 OCR 只需要同一份 RGBA。转换后立即清零临时 HDR 像素。
    let result = check_image_size(image.width(), image.height())
        .map(|()| SensitiveRgbaImage::new(image.to_sdr()));
    image.into_bytes().fill(0);
    result
}

fn capture_monitor(monitor: &xcap::Monitor) -> Result<SensitiveRgbaImage, CaptureError> {
    #[cfg(target_os = "macos")]
    {
        // xcap 的 HDR 截图通过 ScreenCaptureKit 关闭光标合成。普通截图可能把 I 形指针截进文字。
        let hdr = monitor
            .capture_image_hdr()
            .map_err(|_| CaptureError::Failed)?;
        freeze_hdr(hdr)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let image =
            SensitiveRgbaImage::new(monitor.capture_image().map_err(|_| CaptureError::Failed)?);
        check_image_size(image.image().width(), image.image().height())?;
        Ok(image)
    }
}

/// 只冻结像素并返回布局，让框选窗口无需等待预览编码。
pub(crate) fn freeze_displays(
    layout: Vec<nsh_core::desktop::Display>,
) -> Result<(Vec<FrozenDisplay>, FrozenSnapshot), CaptureError> {
    if !screen_recording_granted() {
        return Err(CaptureError::PermissionDenied);
    }
    let monitors = xcap::Monitor::all().map_err(|_| CaptureError::Failed)?;
    if monitors.is_empty() {
        return Err(CaptureError::Failed);
    }
    if monitors.len() != layout.len() {
        return Err(CaptureError::DisplayMismatch);
    }
    #[cfg(target_os = "windows")]
    let mut layout = layout;
    let mut displays = Vec::with_capacity(monitors.len());
    let mut images = Vec::with_capacity(monitors.len());
    for monitor in &monitors {
        #[cfg(not(target_os = "windows"))]
        let display = DisplayInfo {
            x: f64::from(monitor.x().map_err(|_| CaptureError::Failed)?),
            y: f64::from(monitor.y().map_err(|_| CaptureError::Failed)?),
            width: f64::from(monitor.width().map_err(|_| CaptureError::Failed)?),
            height: f64::from(monitor.height().map_err(|_| CaptureError::Failed)?),
            scale: f64::from(monitor.scale_factor().map_err(|_| CaptureError::Failed)?),
        };
        let image = capture_monitor(monitor)?;
        #[cfg(target_os = "windows")]
        let display = windows::take_display(
            &mut layout,
            windows::monitor_id(monitor)?,
            image.image().dimensions(),
        )?;
        images.push(image);
        displays.push(display);
    }

    let mut frozen = Vec::with_capacity(displays.len());
    for display in &displays {
        frozen.push(FrozenDisplay {
            scale: display.scale,
            x: display.x,
            y: display.y,
            point_width: display.width,
            point_height: display.height,
        });
    }

    Ok((frozen, FrozenSnapshot { displays, images }))
}

impl FrozenSnapshot {
    pub(crate) fn preview(&self, index: u32) -> Result<String, CaptureError> {
        let image = self
            .images
            .get(index as usize)
            .ok_or(CaptureError::OutOfBounds)?;
        let png = encode_png(image)?;
        let mut src = String::from("data:image/png;base64,");
        STANDARD.encode_string(png.as_slice(), &mut src);
        Ok(src)
    }
}

/// 从冻结像素裁切并合成选区，不读取当前屏幕。
pub(crate) fn crop_frozen(
    snapshot: &FrozenSnapshot,
    region: ScreenRegion,
) -> Result<SensitiveRgbaImage, CaptureError> {
    let plan = plan_capture(region, &snapshot.displays)?;
    Ok(compose_images(&plan, &snapshot.displays, &snapshot.images))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn display(x: f64, y: f64, width: f64, height: f64, scale: f64) -> DisplayInfo {
        DisplayInfo {
            x,
            y,
            width,
            height,
            scale,
        }
    }

    fn region(x: f64, y: f64, width: f64, height: f64) -> ScreenRegion {
        ScreenRegion {
            x,
            y,
            width,
            height,
        }
    }

    #[test]
    fn png_writer_stops_at_size_limit_and_marks_overflow() {
        let mut bytes = Vec::new();
        let mut exceeded_limit = false;
        let mut writer = BoundedWriter {
            bytes: &mut bytes,
            limit: 4,
            exceeded_limit: &mut exceeded_limit,
        };
        writer.write_all(&[1, 2, 3, 4]).unwrap();
        assert!(writer.write_all(&[5]).is_err());
        assert_eq!(bytes, [1, 2, 3, 4]);
        assert!(exceeded_limit);
    }

    #[test]
    fn invalid_regions_are_rejected() {
        let displays = [display(0.0, 0.0, 100.0, 100.0, 1.0)];
        for value in [
            region(0.0, 0.0, 0.0, 10.0),
            region(0.0, 0.0, -1.0, 10.0),
            region(f64::NAN, 0.0, 10.0, 10.0),
            region(0.0, f64::INFINITY, 10.0, 10.0),
        ] {
            assert_eq!(
                plan_capture(value, &displays),
                Err(CaptureError::InvalidRegion)
            );
        }
    }

    #[test]
    fn retina_region_uses_physical_output_pixels() {
        let displays = [display(0.0, 0.0, 100.0, 50.0, 2.0)];
        let plan = plan_capture(region(10.0, 5.0, 20.0, 10.0), &displays).unwrap();
        assert_eq!((plan.width, plan.height), (40, 20));
        assert_eq!(plan.scale, 2.0);
        assert_eq!(plan.pieces.len(), 1);
        assert_eq!((plan.pieces[0].target_x, plan.pieces[0].target_y), (0, 0));
    }

    #[test]
    fn negative_display_coordinates_are_supported() {
        let displays = [display(-100.0, -50.0, 100.0, 50.0, 1.0)];
        let plan = plan_capture(region(-90.0, -40.0, 20.0, 10.0), &displays).unwrap();
        assert_eq!((plan.width, plan.height), (20, 10));
        assert_eq!(
            plan.pieces[0].source_rect(&displays[0], (100, 50)),
            (10, 10, 20, 10)
        );
    }

    #[test]
    fn crop_uses_actual_snapshot_dimensions_and_rounds_outward() {
        let displays = [display(-100.0, 0.0, 100.0, 50.0, 2.0)];
        let plan = plan_capture(region(-89.5, 5.5, 20.0, 10.0), &displays).unwrap();
        assert_eq!((plan.width, plan.height), (40, 20));
        assert_eq!(
            plan.pieces[0].source_rect(&displays[0], (150, 80)),
            (15, 8, 31, 17)
        );
    }

    #[test]
    fn cross_display_region_uses_maximum_scale_and_full_width() {
        let displays = [
            display(0.0, 0.0, 100.0, 100.0, 1.0),
            display(100.0, 0.0, 100.0, 100.0, 2.0),
        ];
        let plan = plan_capture(region(50.0, 0.0, 100.0, 100.0), &displays).unwrap();
        assert_eq!((plan.width, plan.height), (200, 200));
        assert_eq!(plan.scale, 2.0);
        assert_eq!(plan.pieces.len(), 2);
        assert_eq!(plan.pieces[0].target_width, 100);
        assert_eq!(plan.pieces[1].target_x, 100);
        assert_eq!(plan.pieces[1].target_width, 100);
    }

    #[test]
    fn partially_out_of_bounds_and_display_gaps_are_rejected() {
        let displays = [display(0.0, 0.0, 100.0, 100.0, 1.0)];
        assert_eq!(
            plan_capture(region(-1.0, 0.0, 10.0, 10.0), &displays),
            Err(CaptureError::OutOfBounds)
        );
        let displays = [
            display(0.0, 0.0, 100.0, 100.0, 1.0),
            display(200.0, 0.0, 100.0, 100.0, 1.0),
        ];
        assert_eq!(
            plan_capture(region(50.0, 0.0, 200.0, 100.0), &displays),
            Err(CaptureError::OutOfBounds)
        );
    }

    #[test]
    fn oversized_region_is_rejected_before_allocation() {
        let displays = [display(0.0, 0.0, 100_000.0, 100_000.0, 1.0)];
        assert_eq!(
            plan_capture(region(0.0, 0.0, 100_000.0, 100_000.0), &displays),
            Err(CaptureError::TooLarge)
        );
    }

    #[test]
    fn only_selected_monitor_is_composed() {
        let displays = [
            display(0.0, 0.0, 100.0, 100.0, 1.0),
            display(100.0, 0.0, 100.0, 100.0, 2.0),
        ];
        let selected = region(120.0, 10.0, 20.0, 20.0);
        let plan = plan_capture(selected, &displays).unwrap();
        let mut right = RgbaImage::new(200, 200);
        right
            .pixels_mut()
            .for_each(|pixel| *pixel = image::Rgba([0, 0, 255, 255]));
        let output = compose_images(
            &plan,
            &displays,
            &[
                SensitiveRgbaImage::new(RgbaImage::new(100, 100)),
                SensitiveRgbaImage::new(right),
            ],
        );
        assert_eq!(output.image().dimensions(), (40, 40));
        assert_eq!(
            output.image().get_pixel(0, 0),
            &image::Rgba([0, 0, 255, 255])
        );
    }

    #[test]
    fn mixed_scale_crop_preserves_pixels_across_display_boundary() {
        let displays = [
            display(-2.0, 0.0, 2.0, 2.0, 1.0),
            display(0.0, 0.0, 2.0, 2.0, 2.0),
        ];
        let plan = plan_capture(region(-1.0, 0.0, 2.0, 2.0), &displays).unwrap();
        let images = [
            SensitiveRgbaImage::new(RgbaImage::from_fn(2, 2, |x, _| {
                image::Rgba([x as u8, 0, 0, 255])
            })),
            SensitiveRgbaImage::new(RgbaImage::from_fn(4, 4, |x, y| {
                image::Rgba([0, x as u8, y as u8, 255])
            })),
        ];
        let output = compose_images(&plan, &displays, &images);
        assert_eq!(output.image().dimensions(), (4, 4));
        for (x, y, pixel) in output.image().enumerate_pixels() {
            let expected = if x < 2 {
                [1, 0, 0, 255]
            } else {
                [0, (x - 2) as u8, y as u8, 255]
            };
            assert_eq!(pixel.0, expected);
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn hdr_freeze_preserves_native_size_and_rgb_channels() {
        // 半精度线性 RGB，第一行红、绿，第二行蓝、白。
        let one = 0x3c00u16;
        let samples = [one, 0, 0, 0, one, 0, 0, 0, one, one, one, one];
        let bytes = samples.into_iter().flat_map(u16::to_le_bytes).collect();
        let image = freeze_hdr(xcap::HdrImage::new(2, 2, bytes, 80.0)).unwrap();
        assert_eq!(image.image().dimensions(), (2, 2));
        assert_eq!(
            image.image().as_raw(),
            &[
                255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
            ]
        );
    }

    #[test]
    fn frozen_snapshot_crops_pixels_without_recapturing() {
        let displays = [display(0.0, 0.0, 100.0, 100.0, 1.0)];
        let mut image = RgbaImage::new(100, 100);
        image
            .pixels_mut()
            .for_each(|pixel| *pixel = image::Rgba([0, 0, 255, 255]));
        let snapshot = FrozenSnapshot {
            displays: displays.to_vec(),
            images: vec![SensitiveRgbaImage::new(image)],
        };
        assert_eq!(snapshot.preview(1), Err(CaptureError::OutOfBounds));
        let preview = snapshot.preview(0).unwrap();
        let bytes = STANDARD
            .decode(preview.strip_prefix("data:image/png;base64,").unwrap())
            .unwrap();
        assert_eq!(
            &image::load_from_memory(&bytes).unwrap().to_rgba8(),
            snapshot.images[0].image()
        );
        let output = crop_frozen(&snapshot, region(20.0, 30.0, 10.0, 10.0)).unwrap();
        assert_eq!(output.image().dimensions(), (10, 10));
        assert_eq!(
            output.image().get_pixel(0, 0),
            &image::Rgba([0, 0, 255, 255])
        );
    }

    #[test]
    #[ignore = "requires screen recording permission on the native host"]
    fn real_freeze_and_crop_smoke_returns_pixels() {
        let monitors = xcap::Monitor::all().unwrap();
        let layout = monitors
            .iter()
            .map(|_monitor| {
                let display = nsh_core::desktop::Display::default();
                #[cfg(target_os = "windows")]
                let display = {
                    let mut display = display;
                    display.id = windows::monitor_id(_monitor).unwrap();
                    display.scale_factor = _monitor.scale_factor().unwrap();
                    display.bounds.size.width.0 =
                        _monitor.width().unwrap() as f32 / display.scale_factor;
                    display.bounds.size.height.0 =
                        _monitor.height().unwrap() as f32 / display.scale_factor;
                    display
                };
                display
            })
            .collect();
        let (frozen, snapshot) = freeze_displays(layout).unwrap();
        assert!(!frozen.is_empty());
        let display = &frozen[0];
        let side = display.point_width.min(display.point_height).min(100.0);
        let output = crop_frozen(&snapshot, region(display.x, display.y, side, side)).unwrap();
        assert!(output.image().width() > 0 && output.image().height() > 0);
    }
}
