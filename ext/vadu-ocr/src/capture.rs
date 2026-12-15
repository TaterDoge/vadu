use std::io::{self, Write};

use base64::{Engine as _, engine::general_purpose::STANDARD};
use image::{ExtendedColorType, ImageEncoder, RgbaImage, codecs::png::PngEncoder, imageops};
use nsh_core::prelude::*;

use super::sensitive::{SensitiveBytes, SensitiveRgbaImage};

pub const MAX_CAPTURE_PIXELS: u64 = 40_000_000;
pub const MAX_CAPTURE_PNG_BYTES: usize = 32 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CaptureError {
    InvalidRegion,
    OutOfBounds,
    TooLarge,
    PermissionDenied,
    Failed,
}

#[derive(Debug, Clone, Copy, PartialEq, JsObject)]
pub struct ScreenRegion {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// 冻结画面中的一块显示器图片，`src` 直接供框选遮罩显示。
#[derive(Debug, Clone, PartialEq, JsObject)]
pub struct FrozenDisplay {
    pub src: String,
    pub width: u32,
    pub height: u32,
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

/// 原生侧保留的冻结像素；裁切后立即释放并清零。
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

#[derive(Debug, Clone, Copy, PartialEq)]
struct RectF {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

#[derive(Debug, Clone, PartialEq)]
struct CapturePiece {
    display_index: usize,
    intersection: RectF,
    target_x: u32,
    target_y: u32,
    target_width: u32,
    target_height: u32,
}

#[derive(Debug, Clone, PartialEq)]
struct CapturePlan {
    scale: f64,
    width: u32,
    height: u32,
    pieces: Vec<CapturePiece>,
}

fn plan_capture(
    region: ScreenRegion,
    displays: &[DisplayInfo],
) -> Result<CapturePlan, CaptureError> {
    if !region.x.is_finite()
        || !region.y.is_finite()
        || !region.width.is_finite()
        || !region.height.is_finite()
        || region.width <= 0.0
        || region.height <= 0.0
    {
        return Err(CaptureError::InvalidRegion);
    }
    if displays.is_empty() {
        return Err(CaptureError::OutOfBounds);
    }
    if displays.iter().any(|display| {
        !display.x.is_finite()
            || !display.y.is_finite()
            || !display.width.is_finite()
            || !display.height.is_finite()
            || !display.scale.is_finite()
            || display.width <= 0.0
            || display.height <= 0.0
            || display.scale <= 0.0
    }) {
        return Err(CaptureError::Failed);
    }

    let selected = RectF {
        left: region.x,
        top: region.y,
        right: region.x + region.width,
        bottom: region.y + region.height,
    };
    let intersections = displays
        .iter()
        .enumerate()
        .filter_map(|(index, display)| {
            let intersection = intersect(
                selected,
                RectF {
                    left: display.x,
                    top: display.y,
                    right: display.x + display.width,
                    bottom: display.y + display.height,
                },
            );
            (intersection.width() > 0.0 && intersection.height() > 0.0)
                .then_some((index, intersection))
        })
        .collect::<Vec<_>>();
    if intersections.is_empty() {
        return Err(CaptureError::OutOfBounds);
    }

    let scale = intersections
        .iter()
        .map(|(index, _)| displays[*index].scale)
        .fold(0.0_f64, f64::max);
    let width = pixel_dimension(region.width, scale)?;
    let height = pixel_dimension(region.height, scale)?;
    if u64::from(width) * u64::from(height) > MAX_CAPTURE_PIXELS {
        return Err(CaptureError::TooLarge);
    }

    let covered = union_area(
        &intersections
            .iter()
            .map(|(_, rect)| *rect)
            .collect::<Vec<_>>(),
    );
    let selected_area = region.width * region.height;
    if covered + selected_area * 1e-9 < selected_area {
        return Err(CaptureError::OutOfBounds);
    }

    let pieces = intersections
        .into_iter()
        .map(|(display_index, intersection)| {
            let (target_x, target_width) = pixel_range(
                (intersection.left - region.x) * scale,
                (intersection.right - region.x) * scale,
                width,
            );
            let (target_y, target_height) = pixel_range(
                (intersection.top - region.y) * scale,
                (intersection.bottom - region.y) * scale,
                height,
            );
            CapturePiece {
                display_index,
                intersection,
                target_x,
                target_y,
                target_width,
                target_height,
            }
        })
        .collect();

    Ok(CapturePlan {
        scale,
        width,
        height,
        pieces,
    })
}

fn pixel_dimension(points: f64, scale: f64) -> Result<u32, CaptureError> {
    let pixels = points * scale;
    if !pixels.is_finite() || pixels > f64::from(u32::MAX) {
        return Err(CaptureError::TooLarge);
    }
    Ok(pixels.round().max(1.0) as u32)
}

fn pixel_range(start: f64, end: f64, bound: u32) -> (u32, u32) {
    let mut left = start.round().clamp(0.0, f64::from(bound)) as u32;
    let mut right = end.round().clamp(0.0, f64::from(bound)) as u32;
    if right <= left {
        right = left.saturating_add(1).min(bound);
        if right <= left && left > 0 {
            left -= 1;
            right = left + 1;
        }
    }
    (left, right.saturating_sub(left))
}

fn intersect(a: RectF, b: RectF) -> RectF {
    RectF {
        left: a.left.max(b.left),
        top: a.top.max(b.top),
        right: a.right.min(b.right),
        bottom: a.bottom.min(b.bottom),
    }
}

impl RectF {
    fn width(self) -> f64 {
        self.right - self.left
    }

    fn height(self) -> f64 {
        self.bottom - self.top
    }
}

fn union_area(rects: &[RectF]) -> f64 {
    let mut xs = rects
        .iter()
        .flat_map(|rect| [rect.left, rect.right])
        .collect::<Vec<_>>();
    let mut ys = rects
        .iter()
        .flat_map(|rect| [rect.top, rect.bottom])
        .collect::<Vec<_>>();
    xs.sort_by(f64::total_cmp);
    ys.sort_by(f64::total_cmp);
    xs.dedup_by(|a, b| a == b);
    ys.dedup_by(|a, b| a == b);

    let mut area = 0.0;
    for x_pair in xs.windows(2) {
        for y_pair in ys.windows(2) {
            let x = (x_pair[0] + x_pair[1]) / 2.0;
            let y = (y_pair[0] + y_pair[1]) / 2.0;
            if rects
                .iter()
                .any(|rect| x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom)
            {
                area += (x_pair[1] - x_pair[0]) * (y_pair[1] - y_pair[0]);
            }
        }
    }
    area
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
        let ratio_x = f64::from(source.width()) / display.width;
        let ratio_y = f64::from(source.height()) / display.height;
        let (source_left, source_width) = pixel_range(
            ((piece.intersection.left - display.x) * ratio_x).floor(),
            ((piece.intersection.right - display.x) * ratio_x).ceil(),
            source.width(),
        );
        let (source_top, source_height) = pixel_range(
            ((piece.intersection.top - display.y) * ratio_y).floor(),
            ((piece.intersection.bottom - display.y) * ratio_y).ceil(),
            source.height(),
        );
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

pub(crate) fn request_screen_recording() -> bool {
    #[cfg(target_os = "macos")]
    {
        objc2_core_graphics::CGRequestScreenCaptureAccess()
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
    let encoded = PngEncoder::new(BoundedWriter {
        bytes: png.as_mut_vec(),
        limit: MAX_CAPTURE_PNG_BYTES,
        exceeded_limit: &mut exceeded_limit,
    })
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

/// 快捷键按下时立即冻结所有显示器，返回遮罩图片与可裁切的原生像素。
pub(crate) fn freeze_displays() -> Result<(Vec<FrozenDisplay>, FrozenSnapshot), CaptureError> {
    if !screen_recording_granted() {
        return Err(CaptureError::PermissionDenied);
    }
    let monitors = xcap::Monitor::all().map_err(|_| CaptureError::Failed)?;
    let mut displays = Vec::with_capacity(monitors.len());
    let mut images = Vec::with_capacity(monitors.len());

    // 先抓完全部显示器，再编码；避免多屏之间因 PNG 编码产生时间差。
    for monitor in &monitors {
        let display = DisplayInfo {
            x: f64::from(monitor.x().map_err(|_| CaptureError::Failed)?),
            y: f64::from(monitor.y().map_err(|_| CaptureError::Failed)?),
            width: f64::from(monitor.width().map_err(|_| CaptureError::Failed)?),
            height: f64::from(monitor.height().map_err(|_| CaptureError::Failed)?),
            scale: f64::from(monitor.scale_factor().map_err(|_| CaptureError::Failed)?),
        };
        let image =
            SensitiveRgbaImage::new(monitor.capture_image().map_err(|_| CaptureError::Failed)?);
        let width = image.image().width();
        let height = image.image().height();
        if width == 0 || height == 0 {
            return Err(CaptureError::Failed);
        }
        if u64::from(width) * u64::from(height) > MAX_CAPTURE_PIXELS {
            return Err(CaptureError::TooLarge);
        }
        displays.push(display);
        images.push(image);
    }

    if displays.is_empty() {
        return Err(CaptureError::Failed);
    }

    let mut frozen = Vec::with_capacity(displays.len());
    for (display, image) in displays.iter().zip(&images) {
        let width = image.image().width();
        let height = image.image().height();
        let png = encode_png(image)?;
        frozen.push(FrozenDisplay {
            src: format!("data:image/png;base64,{}", STANDARD.encode(png.as_slice())),
            width,
            height,
            scale: display.scale,
            x: display.x,
            y: display.y,
            point_width: display.width,
            point_height: display.height,
        });
    }

    Ok((frozen, FrozenSnapshot { displays, images }))
}

/// 从冻结像素裁切并合成选区，不读取当前屏幕。
pub(crate) fn crop_frozen(
    snapshot: FrozenSnapshot,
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
        assert_eq!(plan.pieces[0].intersection.left, -90.0);
        assert_eq!(plan.pieces[0].intersection.top, -40.0);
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
        let output = crop_frozen(snapshot, region(20.0, 30.0, 10.0, 10.0)).unwrap();
        assert_eq!(output.image().dimensions(), (10, 10));
        assert_eq!(
            output.image().get_pixel(0, 0),
            &image::Rgba([0, 0, 255, 255])
        );
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn vision_reads_frozen_region() {
        let sample = image::load_from_memory(include_bytes!("../tests/fixtures/hello.png"))
            .unwrap()
            .to_rgba8();
        let mut frame = RgbaImage::new(1000, 400);
        imageops::replace(&mut frame, &sample, 50, 60);
        let snapshot = FrozenSnapshot {
            displays: vec![display(0., 0., 1000., 400., 1.)],
            images: vec![SensitiveRgbaImage::new(frame)],
        };
        let pixels = crop_frozen(snapshot, region(50., 60., 900., 260.)).unwrap();
        let text =
            crate::vision::recognize(pixels, &std::sync::atomic::AtomicBool::new(false)).unwrap();
        assert!(text.to_lowercase().contains("hello"));
    }

    #[test]
    #[ignore = "requires screen recording permission on the native host"]
    fn real_freeze_and_crop_smoke_returns_pixels() {
        let (frozen, snapshot) = freeze_displays().unwrap();
        assert!(!frozen.is_empty());
        let display = &frozen[0];
        let side = display.point_width.min(display.point_height).min(100.0);
        let output = crop_frozen(snapshot, region(display.x, display.y, side, side)).unwrap();
        assert!(output.image().width() > 0 && output.image().height() > 0);
    }
}
