#![allow(unused)]
#![allow(dead_code)]
use std::os::raw::c_void;

type CFTypeRef = *const c_void;
type CGEventRef = *const c_void;
type CGEventSourceRef = *const c_void;
type CGMouseButton = Mouse;

#[repr(i32)]
enum CGEventSourceStateID {
    Private = -1,
    Combined = 0,
    System = 1,
}

#[derive(Clone, Copy)]
#[repr(C)]
struct CGPoint {
    x: f64,
    y: f64,
}

#[link(name = "AppKit", kind = "framework")]
extern "C" {
    fn CGEventCreate(source: CGEventSourceRef) -> CGEventRef;
    fn CGEventGetLocation(event: CGEventRef) -> CGPoint;
    fn CGEventSourceButtonState(stateID: CGEventSourceStateID, button: CGMouseButton) -> bool;
    fn CFRelease(cf: CFTypeRef);
}

#[derive(Clone, Copy)]
#[repr(u16)]
pub enum Mouse {
    Left,
    Right,
    Center,
}

// device_query 4.0.1 只传回两个 i32；用屏幕范围外的点报告失败，不能用有效的 (0, 0)。
pub const UNAVAILABLE_COORDS: (i32, i32) = (i32::MIN, i32::MIN);

unsafe fn location_of(event: CGEventRef) -> (f64, f64) {
    if event.is_null() {
        return (
            f64::from(UNAVAILABLE_COORDS.0),
            f64::from(UNAVAILABLE_COORDS.1),
        );
    }
    let CGPoint { x, y } = CGEventGetLocation(event);
    CFRelease(event);
    (x, y)
}

#[cfg(test)]
mod tests {
    #[test]
    fn missing_event_is_not_released_or_mistaken_for_the_origin() {
        let (x, y) = unsafe { super::location_of(std::ptr::null()) };
        assert_eq!((x as i32, y as i32), super::UNAVAILABLE_COORDS);
        assert_ne!(super::UNAVAILABLE_COORDS, (0, 0));
    }
}

impl Mouse {
    /// Returns the current mouse location.
    /// ```
    /// use readmouse::Mouse;
    /// loop {
    ///   println!("(x,y) = {:?}", Mouse::location());
    /// }
    /// ```
    #[inline(always)]
    pub fn location() -> (f64, f64) {
        unsafe { location_of(CGEventCreate(std::ptr::null())) }
    }

    /// Checks if mouse button is pressed.
    /// ```
    /// use readmouse::Mouse;
    /// loop {
    ///   println!("Left button pressed? {:?}", Mouse::Left.is_pressed());
    /// }
    /// ```
    #[inline(always)]
    pub fn is_pressed(self) -> bool {
        unsafe { CGEventSourceButtonState(CGEventSourceStateID::Combined, self) }
    }
}
