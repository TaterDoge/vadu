use std::ptr::NonNull;

use objc2_application_services::{AXError, AXUIElement, AXValue, AXValueType};
use objc2_core_foundation::{CFRange, CFRetained, CFString, CFType, CGRect};
use unicode_segmentation::UnicodeSegmentation;

use super::{PointerPosition, TextSelection};
use crate::selection::SelectionBounds;

const MAX_SELECTION: isize = 12_000;

pub fn read(pid: i32, id: u32, pointer: PointerPosition) -> Option<TextSelection> {
    // 只查询已验证的前台应用，并缩短跨进程查询的超时。
    let app = unsafe { AXUIElement::new_application(pid) };
    unsafe { app.set_messaging_timeout(0.15) };
    let focused = attribute(&app, "AXFocusedUIElement")?
        .downcast::<AXUIElement>()
        .ok()?;
    unsafe { focused.set_messaging_timeout(0.15) };
    if attribute(&focused, "AXSubrole")
        .and_then(|value| value.downcast::<CFString>().ok())
        .is_some_and(|subrole| subrole.to_string() == "AXSecureTextField")
    {
        return None;
    }
    let range = attribute(&focused, "AXSelectedTextRange")
        .and_then(|value| value.downcast::<AXValue>().ok())
        .and_then(|value| {
            let mut range = CFRange::new(0, 0);
            // AXValue 只会在类型匹配时写入 CFRange。
            unsafe { value.value(AXValueType::CFRange, NonNull::from(&mut range).cast()) }
                .then_some(range)
        });
    if range.is_some_and(|range| range.length == 0 || range.length > MAX_SELECTION) {
        return None;
    }
    let text = attribute(&focused, "AXSelectedText")?
        .downcast::<CFString>()
        .ok()?;
    if text.length() == 0 || text.length() > MAX_SELECTION {
        return None;
    }
    let text = text.to_string();
    if text.trim().is_empty() {
        return None;
    }
    let bounds = range
        .and_then(|range| last_visible_character(range, &text))
        .and_then(|range| bounds_for_range(&focused, range));
    Some(TextSelection {
        id,
        text,
        pointer,
        bounds,
    })
}

fn attribute(element: &AXUIElement, name: &str) -> Option<CFRetained<CFType>> {
    let mut value = std::ptr::null();
    // 'Copy' 返回的 CF 值归调用方持有。
    let result = unsafe {
        element.copy_attribute_value(&CFString::from_str(name), NonNull::from(&mut value))
    };
    retained_value(result, value)
}

fn retained_value(result: AXError, value: *const CFType) -> Option<CFRetained<CFType>> {
    if result != AXError::Success {
        return None;
    }
    NonNull::new(value.cast_mut()).map(|value| unsafe { CFRetained::from_raw(value) })
}

fn bounds_for_range(element: &AXUIElement, mut range: CFRange) -> Option<SelectionBounds> {
    let range = unsafe { AXValue::new(AXValueType::CFRange, NonNull::from(&mut range).cast()) }?;
    let mut value = std::ptr::null();
    let result = unsafe {
        element.copy_parameterized_attribute_value(
            &CFString::from_str("AXBoundsForRange"),
            &range,
            NonNull::from(&mut value),
        )
    };
    let value = retained_value(result, value)?.downcast::<AXValue>().ok()?;
    let mut rect = CGRect::default();
    if !unsafe { value.value(AXValueType::CGRect, NonNull::from(&mut rect).cast()) } {
        return None;
    }
    let bounds = SelectionBounds {
        x: rect.origin.x,
        y: rect.origin.y,
        width: rect.size.width,
        height: rect.size.height,
    };
    (bounds.width > 0.0
        && bounds.height > 0.0
        && [bounds.x, bounds.y, bounds.width, bounds.height]
            .into_iter()
            .all(f64::is_finite))
    .then_some(bounds)
}

fn last_visible_character(range: CFRange, text: &str) -> Option<CFRange> {
    if range.location < 0 || text.encode_utf16().count() as isize != range.length {
        return None;
    }
    let (index, last) = text
        .grapheme_indices(true)
        .rev()
        .find(|(_, grapheme)| !grapheme.trim().is_empty())?;
    let location = range
        .location
        .checked_add(text[..index].encode_utf16().count() as isize)?;
    Some(CFRange::new(location, last.encode_utf16().count() as isize))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounds_target_the_full_emoji_before_trailing_whitespace() {
        let range = last_visible_character(
            CFRange::new(4, 8),
            "中👩‍💻
 ",
        )
        .unwrap();
        assert_eq!((range.location, range.length), (5, 5));
    }

    #[test]
    fn no_bounds_when_text_does_not_match_ax_range_length() {
        assert!(last_visible_character(CFRange::new(4, 1), "😀").is_none());
    }
}
