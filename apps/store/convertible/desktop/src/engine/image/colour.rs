use std::sync::Arc;

use image::DynamicImage;
use moxcms::{
    CmsError, ColorProfile, DataColorSpace, InPlaceTransformExecutor, Layout, TransformOptions,
};
use rayon::prelude::*;

const GREY_GAMMA: f32 = 2.2;
const SPACE: std::ops::Range<usize> = 16..20;

type Transform<T> = Arc<dyn InPlaceTransformExecutor<T> + Send + Sync>;

enum Samples<'a> {
    Eight(&'a mut [u8]),
    Sixteen(&'a mut [u16]),
    Float(&'a mut [f32]),
}

fn samples(image: &mut DynamicImage) -> Option<Samples<'_>> {
    Some(match image {
        DynamicImage::ImageLuma8(buffer) => Samples::Eight(buffer),
        DynamicImage::ImageLumaA8(buffer) => Samples::Eight(buffer),
        DynamicImage::ImageRgb8(buffer) => Samples::Eight(buffer),
        DynamicImage::ImageRgba8(buffer) => Samples::Eight(buffer),
        DynamicImage::ImageLuma16(buffer) => Samples::Sixteen(buffer),
        DynamicImage::ImageLumaA16(buffer) => Samples::Sixteen(buffer),
        DynamicImage::ImageRgb16(buffer) => Samples::Sixteen(buffer),
        DynamicImage::ImageRgba16(buffer) => Samples::Sixteen(buffer),
        DynamicImage::ImageRgb32F(buffer) => Samples::Float(buffer),
        DynamicImage::ImageRgba32F(buffer) => Samples::Float(buffer),
        _ => return None,
    })
}

fn repaint<T: Copy + Default + Send>(
    samples: &mut [T],
    row: usize,
    transform: &Transform<T>,
) -> Result<(), CmsError> {
    samples
        .par_chunks_mut(row)
        .try_for_each(|line| transform.transform(line))
}

fn convert(image: &mut DynamicImage, profile: &[u8]) -> Result<(), CmsError> {
    let source = ColorProfile::new_from_slice(profile)?;
    let color = image.color();
    let (space, target) = if color.has_color() {
        (DataColorSpace::Rgb, ColorProfile::new_srgb())
    } else {
        (
            DataColorSpace::Gray,
            ColorProfile::new_gray_with_gamma(GREY_GAMMA),
        )
    };
    if source.color_space != space {
        return Ok(());
    }
    let layout = match (color.has_color(), color.has_alpha()) {
        (true, true) => Layout::Rgba,
        (true, false) => Layout::Rgb,
        (false, true) => Layout::GrayAlpha,
        (false, false) => Layout::Gray,
    };
    let options = TransformOptions::default();
    let row = image.width() as usize * usize::from(color.channel_count());
    match samples(image) {
        Some(Samples::Eight(samples)) => {
            let transform = source.create_in_place_transform_8bit(layout, &target, options)?;
            repaint(samples, row, &transform)
        }
        Some(Samples::Sixteen(samples)) => {
            let transform = source.create_in_place_transform_16bit(layout, &target, options)?;
            repaint(samples, row, &transform)
        }
        Some(Samples::Float(samples)) => {
            let transform = source.create_in_place_transform_f32(layout, &target, options)?;
            repaint(samples, row, &transform)
        }
        None => Ok(()),
    }
}

pub fn components(profile: &[u8]) -> Option<u8> {
    match profile.get(SPACE)? {
        b"GRAY" => Some(1),
        b"RGB " => Some(3),
        _ => None,
    }
}

pub fn describes(profile: &[u8], image: &DynamicImage) -> bool {
    image.color().has_color() && components(profile) == Some(3)
}

pub fn to_srgb(mut image: DynamicImage, profile: Option<&[u8]>) -> DynamicImage {
    if let Some(profile) = profile {
        let _ = convert(&mut image, profile);
    }
    image
}
