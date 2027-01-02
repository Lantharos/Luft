mod animation;
mod colors;
mod sandboxed;

use std::fs::File;
use std::io::BufReader;
use std::path::{Path, PathBuf};

use image::codecs::gif::GifDecoder;
use image::codecs::jpeg::JpegDecoder;
use image::codecs::png::{CompressionType, FilterType, PngDecoder, PngEncoder};
use image::codecs::webp::WebPDecoder;
use image::{
    AnimationDecoder, DynamicImage, ExtendedColorType, ImageDecoder, ImageEncoder, ImageFormat,
    ImageReader, RgbaImage,
};
use rayon::prelude::*;

pub use animation::{Animation, Playing};

use super::drawing::Drawing;
use crate::cache;
use crate::folder::kinds::extension;

const CACHE_BUDGET: u64 = 1 << 30;
const ROWS: usize = 64;

/// A picture as it goes to the screen, with its colours multiplied by their opacity.
pub struct Pixels {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

pub enum Opened {
    Picture(Pixels),
    /// The first picture of an animation, and the rest of it.
    Moving(Pixels, Animation),
    Drawing(Drawing),
}

/// Reads a picture upright and in the colours of the screen.
pub fn open(path: &Path) -> Result<Opened, String> {
    if matches!(extension(path).as_str(), "svg" | "svgz") {
        return Drawing::open(path).map(Opened::Drawing);
    }
    match format(path) {
        Some(format) => common(path, format).or_else(|_| sandboxed::open(path)),
        None => sandboxed::open(path),
    }
}

/// The formats that are read here, which is faster than asking a program in a sandbox of its own.
fn format(path: &Path) -> Option<ImageFormat> {
    let format = ImageReader::open(path)
        .ok()?
        .with_guessed_format()
        .ok()?
        .format()?;
    format.reading_enabled().then_some(format)
}

fn common(path: &Path, format: ImageFormat) -> Result<Opened, String> {
    let file = || File::open(path).map(BufReader::new).map_err(failed);
    match format {
        ImageFormat::Gif => {
            let mut frames = GifDecoder::new(file()?).map_err(failed)?.into_frames();
            let first = frames.next().ok_or("empty")?.map_err(failed)?;
            return Ok(if frames.next().is_some() {
                Opened::Moving(
                    from_rgba(first.into_buffer()),
                    Animation::common(path, format),
                )
            } else {
                Opened::Picture(from_rgba(first.into_buffer()))
            });
        }
        ImageFormat::Png => {
            let decoder = PngDecoder::new(file()?).map_err(failed)?;
            if decoder.is_apng().map_err(failed)? {
                let frames = decoder.apng().map_err(failed)?.into_frames();
                return moving(path, format, frames);
            }
            return still(decoder).map(Opened::Picture);
        }
        ImageFormat::WebP => {
            let decoder = WebPDecoder::new(file()?).map_err(failed)?;
            if decoder.has_animation() {
                return moving(path, format, decoder.into_frames());
            }
            return still(decoder).map(Opened::Picture);
        }
        ImageFormat::Jpeg => {
            return still(JpegDecoder::new(file()?).map_err(failed)?).map(Opened::Picture);
        }
        _ => {}
    }
    let mut reader = ImageReader::with_format(file()?, format);
    reader.no_limits();
    still(reader.into_decoder().map_err(failed)?).map(Opened::Picture)
}

fn moving(path: &Path, format: ImageFormat, mut frames: image::Frames) -> Result<Opened, String> {
    let first = frames.next().ok_or("empty")?.map_err(failed)?;
    Ok(Opened::Moving(
        from_rgba(first.into_buffer()),
        Animation::common(path, format),
    ))
}

fn still(mut decoder: impl ImageDecoder) -> Result<Pixels, String> {
    let orientation = decoder.orientation().map_err(failed)?;
    let profile = decoder.icc_profile().ok().flatten();
    let mut picture = DynamicImage::from_decoder(decoder).map_err(failed)?;
    picture.apply_orientation(orientation);
    let opaque = !picture.color().has_alpha();
    let mut picture = picture.into_rgba8();
    if let Some(profile) = profile {
        colors::to_screen(&profile, &mut picture);
    }
    Ok(if opaque {
        plain(picture)
    } else {
        from_rgba(picture)
    })
}

fn plain(picture: RgbaImage) -> Pixels {
    let (width, height) = picture.dimensions();
    Pixels {
        width,
        height,
        rgba: picture.into_raw(),
    }
}

fn from_rgba(picture: RgbaImage) -> Pixels {
    let mut pixels = plain(picture);
    multiply(&mut pixels);
    pixels
}

fn multiply(pixels: &mut Pixels) {
    let row = pixels.width as usize * 4;
    pixels.rgba.par_chunks_mut(row * ROWS).for_each(|rows| {
        for pixel in rows.as_chunks_mut::<4>().0 {
            let alpha = u16::from(pixel[3]);
            for channel in &mut pixel[..3] {
                *channel = ((u16::from(*channel) * alpha + 127) / 255) as u8;
            }
        }
    });
}

fn divide(pixels: &mut Pixels) {
    for pixel in pixels.rgba.as_chunks_mut::<4>().0 {
        let alpha = u16::from(pixel[3]);
        if alpha != 0 && alpha != 255 {
            for channel in &mut pixel[..3] {
                *channel = ((u16::from(*channel) * 255 + alpha / 2) / alpha).min(255) as u8;
            }
        }
    }
}

/// The picture as a PNG file, for what reads nothing else.
pub fn as_png(path: &Path) -> Result<PathBuf, String> {
    if extension(path) == "png" {
        return Ok(path.to_path_buf());
    }
    let folder = cache::folder("pictures")?;
    let target = folder.join(format!("{}.png", cache::key(path)?));
    if target.is_file() {
        cache::touch(&target);
        return Ok(target);
    }
    let mut pixels = match open(path)? {
        Opened::Picture(pixels) | Opened::Moving(pixels, _) => pixels,
        Opened::Drawing(drawing) => {
            drawing.render(drawing.width.max(drawing.height).max(2048.0))?
        }
    };
    divide(&mut pixels);
    let mut png = Vec::new();
    PngEncoder::new_with_quality(&mut png, CompressionType::Fast, FilterType::Adaptive)
        .write_image(
            &pixels.rgba,
            pixels.width,
            pixels.height,
            ExtendedColorType::Rgba8,
        )
        .map_err(failed)?;
    luft_app::files::replace(&target, &png).map_err(failed)?;
    cache::prune(&folder, CACHE_BUDGET);
    Ok(target)
}

fn failed(error: impl std::fmt::Display) -> String {
    error.to_string()
}
