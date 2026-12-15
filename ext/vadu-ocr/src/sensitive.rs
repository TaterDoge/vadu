use image::RgbaImage;

pub(crate) struct SensitiveBytes(Vec<u8>);

impl SensitiveBytes {
    pub(crate) fn new(bytes: Vec<u8>) -> Self {
        Self(bytes)
    }

    pub(crate) fn as_slice(&self) -> &[u8] {
        &self.0
    }

    pub(crate) fn as_mut_vec(&mut self) -> &mut Vec<u8> {
        &mut self.0
    }

    fn clear(&mut self) {
        self.0.fill(0);
    }
}

impl Drop for SensitiveBytes {
    fn drop(&mut self) {
        self.clear();
    }
}

pub(crate) struct SensitiveRgbaImage(RgbaImage);

impl SensitiveRgbaImage {
    pub(crate) fn new(image: RgbaImage) -> Self {
        Self(image)
    }

    pub(crate) fn image(&self) -> &RgbaImage {
        &self.0
    }

    pub(crate) fn image_mut(&mut self) -> &mut RgbaImage {
        &mut self.0
    }

    fn clear(&mut self) {
        self.0.as_mut().fill(0);
    }
}

impl Drop for SensitiveRgbaImage {
    fn drop(&mut self) {
        self.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::{SensitiveBytes, SensitiveRgbaImage};
    use image::{Rgba, RgbaImage};

    #[test]
    fn byte_buffer_clear_zeroes_owned_memory() {
        let mut bytes = SensitiveBytes::new(vec![1, 2, 3]);
        bytes.clear();
        assert_eq!(bytes.as_slice(), &[0, 0, 0]);
    }

    #[test]
    fn rgba_image_clear_zeroes_owned_pixels() {
        let mut image = SensitiveRgbaImage::new(RgbaImage::from_pixel(1, 1, Rgba([1, 2, 3, 4])));
        image.clear();
        assert_eq!(image.image().get_pixel(0, 0), &Rgba([0; 4]));
    }
}
