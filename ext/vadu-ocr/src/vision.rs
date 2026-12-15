use std::{
    ffi::c_void,
    ptr::{self, NonNull},
    sync::atomic::AtomicBool,
};

use objc2::{
    AnyThread,
    rc::autoreleasepool,
    runtime::{AnyObject, NSObjectProtocol},
    sel,
};
use objc2_core_foundation::CFRetained;
use objc2_core_graphics::{
    CGBitmapInfo, CGColorRenderingIntent, CGColorSpace, CGDataProvider, CGImage, CGImageAlphaInfo,
};
use objc2_foundation::{NSArray, NSDictionary, NSLocale, NSString};
use objc2_vision::{
    VNImageOption, VNImageRequestHandler, VNRecognizeTextRequest, VNRequest,
    VNRequestTextRecognitionLevel,
};

use crate::{SafeError, recognize::check_cancelled, sensitive::SensitiveRgbaImage};

struct Line {
    text: String,
    x: f64,
    y: f64,
}

unsafe extern "C-unwind" fn release_buffer(
    info: *mut c_void,
    _data: NonNull<c_void>,
    _size: usize,
) {
    if !info.is_null() {
        // SAFETY: info 来自 with_data 的 Box::into_raw，只在这里释放一次。
        drop(unsafe { Box::from_raw(info.cast::<SensitiveRgbaImage>()) });
    }
}

fn cg_image(crop: SensitiveRgbaImage) -> Result<CFRetained<CGImage>, SafeError> {
    let (width, height) = crop.image().dimensions();
    let buffer = Box::new(crop);
    let data = buffer.image().as_raw();
    let size = data.len();
    let ptr = data.as_ptr().cast();
    let info = Box::into_raw(buffer).cast();
    // 成功时由 Core Graphics 在最后一次读取后释放像素。
    let Some(provider) =
        (unsafe { CGDataProvider::with_data(info, ptr, size, Some(release_buffer)) })
    else {
        drop(unsafe { Box::from_raw(info.cast::<SensitiveRgbaImage>()) });
        return Err(SafeError::InvalidImage);
    };
    let color_space = CGColorSpace::new_device_rgb().ok_or(SafeError::InvalidImage)?;
    let image = unsafe {
        CGImage::new(
            width as usize,
            height as usize,
            8,
            32,
            width as usize * 4,
            Some(&color_space),
            CGBitmapInfo(CGImageAlphaInfo::NoneSkipLast.0),
            Some(&provider),
            ptr::null(),
            false,
            CGColorRenderingIntent::RenderingIntentDefault,
        )
    }
    .ok_or(SafeError::InvalidImage)?;
    Ok(image)
}

fn language_candidates() -> Vec<String> {
    let mut candidates = Vec::new();
    for locale in NSLocale::preferredLanguages().iter() {
        let value = locale.to_string();
        let parts: Vec<&str> = value.split(['-', '_']).collect();
        let Some(language) = parts.first() else {
            continue;
        };
        let candidate = match *language {
            "zh" => {
                let traditional = parts.iter().any(|part| {
                    part.eq_ignore_ascii_case("hant")
                        || part.eq_ignore_ascii_case("tw")
                        || part.eq_ignore_ascii_case("hk")
                        || part.eq_ignore_ascii_case("mo")
                });
                if traditional { "zh-Hant" } else { "zh-Hans" }.to_owned()
            }
            "ja" => "ja-JP".to_owned(),
            "ko" => "ko-KR".to_owned(),
            _ => match parts.get(1) {
                Some(region) if region.len() == 2 => {
                    format!("{language}-{}", region.to_ascii_uppercase())
                }
                _ => (*language).to_owned(),
            },
        };
        if !candidates.contains(&candidate) {
            candidates.push(candidate);
        }
    }
    candidates
}

fn apply_languages(request: &VNRecognizeTextRequest) {
    // SAFETY: 查询当前请求配置支持的语言，失败时保留系统默认语言。
    let Some(supported) = (unsafe { request.supportedRecognitionLanguagesAndReturnError() }).ok()
    else {
        return;
    };
    let supported: Vec<String> = supported.iter().map(|value| value.to_string()).collect();
    let available: Vec<objc2::rc::Retained<NSString>> = language_candidates()
        .into_iter()
        .filter(|candidate| supported.contains(candidate))
        .map(|candidate| NSString::from_str(&candidate))
        .collect();
    if !available.is_empty() {
        request.setRecognitionLanguages(&NSArray::from_retained_slice(&available));
    }
}

fn recognized_lines(
    image: &CGImage,
    level: VNRequestTextRecognitionLevel,
    automatically_detect_language: bool,
) -> Result<Vec<Line>, SafeError> {
    let request = VNRecognizeTextRequest::new();
    request.setRecognitionLevel(level);
    request.setUsesLanguageCorrection(true);
    let detects_language = request.respondsToSelector(sel!(setAutomaticallyDetectsLanguage:));
    if detects_language {
        request.setAutomaticallyDetectsLanguage(automatically_detect_language);
    }
    apply_languages(&request);

    let options = NSDictionary::<VNImageOption, AnyObject>::new();
    // SAFETY: image 在 handler 生命周期内保持有效且不被修改。
    let handler = unsafe {
        VNImageRequestHandler::initWithCGImage_options(
            VNImageRequestHandler::alloc(),
            image,
            &options,
        )
    };
    let base: objc2::rc::Retained<VNRequest> = request.clone().into_super().into_super();
    let requests = NSArray::from_slice(&[&*base]);
    // SAFETY: perform 同步执行，失败时没有可用结果。
    handler
        .performRequests_error(&requests)
        .map_err(|_| SafeError::InferenceFailed)?;
    let Some(results) = request.results() else {
        return Ok(Vec::new());
    };
    let mut lines = Vec::new();
    for observation in results.iter() {
        let candidates = observation.topCandidates(1);
        let Some(candidate) = candidates.iter().next() else {
            continue;
        };
        // SAFETY: observation 来自本次请求的结果。
        let bounds = unsafe { observation.boundingBox() };
        lines.push(Line {
            text: candidate.string().to_string(),
            x: bounds.origin.x,
            y: bounds.origin.y + bounds.size.height / 2.0,
        });
    }
    Ok(lines)
}

fn join_lines(mut lines: Vec<Line>) -> String {
    lines.retain(|line| !line.text.trim().is_empty());
    lines.sort_by(|a, b| {
        let row_a = (1.0 - a.y) * 50.0;
        let row_b = (1.0 - b.y) * 50.0;
        if (row_a - row_b).abs() >= 0.5 {
            row_a.total_cmp(&row_b)
        } else {
            a.x.total_cmp(&b.x)
        }
    });
    lines
        .into_iter()
        .map(|line| line.text)
        .collect::<Vec<_>>()
        .join("\n")
}

pub(crate) fn recognize(
    crop: SensitiveRgbaImage,
    cancelled: &AtomicBool,
) -> Result<String, SafeError> {
    check_cancelled(cancelled)?;
    autoreleasepool(|_| {
        let image = cg_image(crop)?;
        check_cancelled(cancelled)?;

        let mut lines = recognized_lines(&image, VNRequestTextRecognitionLevel::Accurate, true)?;
        check_cancelled(cancelled)?;
        if lines.is_empty() {
            lines = recognized_lines(&image, VNRequestTextRecognitionLevel::Fast, false)?;
            check_cancelled(cancelled)?;
        }
        Ok(join_lines(lines))
    })
}

#[cfg(test)]
mod tests {
    use super::{Line, join_lines};

    #[test]
    fn lines_join_by_row_and_column() {
        let text = join_lines(vec![
            Line {
                text: "右".to_owned(),
                x: 0.6,
                y: 0.9,
            },
            Line {
                text: "左".to_owned(),
                x: 0.1,
                y: 0.9,
            },
            Line {
                text: "下".to_owned(),
                x: 0.1,
                y: 0.5,
            },
        ]);
        assert_eq!(text, "左\n右\n下");
    }
}
