//! 仅计算屏幕逻辑坐标与冻结图像像素的对应关系，不读取屏幕或图像。
use super::{CaptureError, DisplayInfo, MAX_CAPTURE_PIXELS, ScreenRegion};

#[derive(Debug, Clone, Copy, PartialEq)]
struct RectF {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub(super) struct CapturePiece {
    pub(super) display_index: usize,
    intersection: RectF,
    pub(super) target_x: u32,
    pub(super) target_y: u32,
    pub(super) target_width: u32,
    pub(super) target_height: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub(super) struct CapturePlan {
    pub(super) scale: f64,
    pub(super) width: u32,
    pub(super) height: u32,
    pub(super) pieces: Vec<CapturePiece>,
}

pub(super) fn plan_capture(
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

impl CapturePiece {
    // 冻结图像的实际像素尺寸可能与标称缩放不同。向外取整，保留边缘像素。
    pub(super) fn source_rect(
        &self,
        display: &DisplayInfo,
        (width, height): (u32, u32),
    ) -> (u32, u32, u32, u32) {
        let ratio_x = f64::from(width) / display.width;
        let ratio_y = f64::from(height) / display.height;
        let (source_left, source_width) = pixel_range(
            ((self.intersection.left - display.x) * ratio_x).floor(),
            ((self.intersection.right - display.x) * ratio_x).ceil(),
            width,
        );
        let (source_top, source_height) = pixel_range(
            ((self.intersection.top - display.y) * ratio_y).floor(),
            ((self.intersection.bottom - display.y) * ratio_y).ceil(),
            height,
        );
        (source_left, source_top, source_width, source_height)
    }
}
