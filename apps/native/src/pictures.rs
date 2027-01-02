use std::path::Path;

use adler::Image;
use hayro::hayro_interpret::InterpreterSettings;
use hayro::hayro_syntax::{Pdf, page::Page};
use hayro::{PixmapSettings, RenderCache, RenderSettings, render};
use image::RgbaImage;

/// A picture no larger than this, in any format the system reads.
pub fn read(path: &Path, max: u32) -> Option<Image> {
    let pixels = match luft_app::thumbnails::preview(path, max) {
        Some(result) => result.ok()?,
        None => pixbuf(path, max as i32)?,
    };
    let (width, height) = pixels.dimensions();
    let mut rgba = pixels.into_raw();
    for pixel in rgba.as_chunks_mut::<4>().0 {
        let alpha = u16::from(pixel[3]);
        if alpha != 255 {
            for value in &mut pixel[..3] {
                *value = ((u16::from(*value) * alpha + 127) / 255) as u8;
            }
        }
    }
    Some(Image::from_premultiplied(width, height, rgba))
}

fn pixbuf(path: &Path, max: i32) -> Option<RgbaImage> {
    let original = gdk_pixbuf::Pixbuf::from_file_at_scale(path, max, max, true).ok()?;
    let pixels = original.apply_embedded_orientation()?;
    let (width, height) = (pixels.width() as u32, pixels.height() as u32);
    let channels = pixels.n_channels() as usize;
    let data = pixels.read_pixel_bytes();
    let mut rgba = Vec::with_capacity((width * height * 4) as usize);
    for line in data.chunks(pixels.rowstride() as usize) {
        if channels == 4 {
            rgba.extend_from_slice(&line[..width as usize * channels]);
        } else {
            for pixel in line.chunks_exact(channels).take(width as usize) {
                rgba.extend_from_slice(pixel);
                rgba.push(255);
            }
        }
    }
    RgbaImage::from_raw(width, height, rgba)
}

/// A small picture of a PDF or of a picture in a format thumbnails aren't made of elsewhere.
pub fn thumbnail(path: &Path, mime: &str, max: u32) -> Option<RgbaImage> {
    if mime == "application/pdf" {
        let page = cover(path, max as f32)?;
        RgbaImage::from_raw(page.width, page.height, page.pixels.to_vec())
    } else if mime.starts_with("image/") {
        pixbuf(path, max as i32)
    } else {
        None
    }
}

/// The first page of a PDF, unless it is too large for a quick look.
pub fn cover(path: &Path, max: f32) -> Option<Image> {
    if path.metadata().ok()?.len() > 32 * 1024 * 1024 {
        return None;
    }
    let document = Pdf::new(std::fs::read(path).ok()?).ok()?;
    page(document.pages().first()?, &RenderCache::new(), max, max)
}

/// A page of a PDF, as large as it fits.
pub fn page<'a>(
    page: &'a Page<'a>,
    cache: &RenderCache<'a>,
    max_width: f32,
    max_height: f32,
) -> Option<Image> {
    let (width, height) = page.render_dimensions();
    let scale = (max_width / width).min(max_height / height);
    if !scale.is_finite() || width * scale < 1. || height * scale < 1. {
        return None;
    }
    let pixmap = render(
        page,
        cache,
        &InterpreterSettings::default(),
        &RenderSettings::default(),
        &PixmapSettings {
            x_scale: scale,
            y_scale: scale,
            bg_color: hayro::vello_cpu::color::palette::css::WHITE,
        },
    );
    Some(Image::from_premultiplied_arc(
        pixmap.width().into(),
        pixmap.height().into(),
        pixmap.data_as_u8_slice().into(),
    ))
}
