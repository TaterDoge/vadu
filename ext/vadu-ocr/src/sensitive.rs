use image::{DynamicImage, ImageBuffer, Pixel, RgbaImage};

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

    pub(crate) fn into_inner(mut self) -> Vec<u8> {
        std::mem::take(&mut self.0)
    }
}

impl Drop for SensitiveBytes {
    fn drop(&mut self) {
        self.clear();
    }
}

pub(crate) struct SensitiveDynamicImage(DynamicImage);

impl SensitiveDynamicImage {
    pub(crate) fn new(image: DynamicImage) -> Self {
        Self(image)
    }

    pub(crate) fn image(&self) -> &DynamicImage {
        &self.0
    }

    fn clear(&mut self) {
        match &mut self.0 {
            DynamicImage::ImageLuma8(image) => clear_image(image),
            DynamicImage::ImageLumaA8(image) => clear_image(image),
            DynamicImage::ImageRgb8(image) => clear_image(image),
            DynamicImage::ImageRgba8(image) => clear_image(image),
            DynamicImage::ImageLuma16(image) => clear_image(image),
            DynamicImage::ImageLumaA16(image) => clear_image(image),
            DynamicImage::ImageRgb16(image) => clear_image(image),
            DynamicImage::ImageRgba16(image) => clear_image(image),
            DynamicImage::ImageRgb32F(image) => clear_image(image),
            DynamicImage::ImageRgba32F(image) => clear_image(image),
            // DynamicImage 是 non_exhaustive；升级 image 时须为新增像素格式补清零分支。
            _ => {}
        }
    }
}

impl Drop for SensitiveDynamicImage {
    fn drop(&mut self) {
        self.clear();
    }
}

fn clear_image<P>(image: &mut ImageBuffer<P, Vec<P::Subpixel>>)
where
    P: Pixel,
    P::Subpixel: Default,
{
    image.pixels_mut().for_each(|pixel| {
        for channel in pixel.channels_mut() {
            *channel = P::Subpixel::default();
        }
    });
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
        clear_image(&mut self.0);
    }
}

impl Drop for SensitiveRgbaImage {
    fn drop(&mut self) {
        self.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::{SensitiveBytes, SensitiveDynamicImage, SensitiveRgbaImage};
    use image::{DynamicImage, Rgba, RgbaImage};

    #[test]
    fn byte_buffer_clear_zeroes_owned_memory() {
        let mut bytes = SensitiveBytes::new(vec![1, 2, 3]);
        bytes.clear();
        assert_eq!(bytes.as_slice(), &[0, 0, 0]);
    }

    #[test]
    fn byte_buffer_is_transferred_on_success() {
        let mut bytes = SensitiveBytes::new(vec![1, 2, 3]);
        bytes.as_mut_vec()[0] = 4;
        assert_eq!(bytes.as_slice(), &[4, 2, 3]);
        assert_eq!(bytes.into_inner(), vec![4, 2, 3]);
    }

    #[test]
    fn dynamic_image_clear_zeroes_owned_pixels() {
        let mut image = SensitiveDynamicImage::new(DynamicImage::ImageRgba8(
            RgbaImage::from_pixel(1, 1, Rgba([1, 2, 3, 4])),
        ));
        image.clear();
        assert_eq!(
            image.image().as_rgba8().unwrap().get_pixel(0, 0),
            &Rgba([0; 4])
        );
    }

    #[test]
    fn rgba_image_clear_zeroes_owned_pixels() {
        let mut image = SensitiveRgbaImage::new(RgbaImage::from_pixel(1, 1, Rgba([1, 2, 3, 4])));
        image.clear();
        assert_eq!(image.image().get_pixel(0, 0), &Rgba([0; 4]));
    }
}
