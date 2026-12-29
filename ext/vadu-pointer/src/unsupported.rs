use super::{PointerPosition, selection::Listener};

pub fn supported() -> bool {
    false
}
pub fn position() -> Option<PointerPosition> {
    None
}
pub fn at(_: (f64, f64)) -> Option<PointerPosition> {
    None
}
pub fn foreground() -> Option<u32> {
    None
}
pub fn listen(_: &Listener) -> Option<()> {
    None
}
pub fn selected_text() -> Option<String> {
    None
}
