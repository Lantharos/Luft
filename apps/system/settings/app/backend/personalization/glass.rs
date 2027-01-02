use adler::shell::Image;
use gdk_pixbuf::Pixbuf;
use gio::prelude::*;
use image::{Rgba, RgbaImage, imageops::fast_blur};

use super::super::settings::words::LockMaterial;

/// How a material changes what is behind it.
struct Look {
    zoom: f64,
    /// As a share of the height.
    blur: f32,
    saturation: f32,
    brightness: f32,
}

impl LockMaterial {
    pub const ALL: [Self; 6] = [
        Self::Frosted,
        Self::Fluted,
        Self::Luca,
        Self::Maris,
        Self::Rina,
        Self::Clear,
    ];

    fn look(self, dark: bool) -> Look {
        let (zoom, blur, saturation, brightness) = match self {
            Self::Frosted => (1.28, 0.06, if dark { 1.0 } else { 1.5 }, 0.65),
            Self::Luca => (1.13, 0.025, if dark { 1.35 } else { 1.4 }, 0.78),
            Self::Maris => (1.2, 0.04, if dark { 0.5 } else { 0.55 }, 0.56),
            Self::Rina => (1.04, 0.007, 1.1, 0.94),
            Self::Fluted => (1.03, 0.0055, 1.0, 0.45),
            Self::Clear => (1.0, 0.0, 1.0, 1.0),
        };
        Look {
            zoom,
            blur,
            saturation,
            brightness,
        }
    }
}

/// How much larger than shown a picture opens, as materials zoom in on it.
const SPARE: f64 = 9.0 / 7.0;

pub struct Picture(Pixbuf);

impl Picture {
    /// Opens a picture from a path or URI, large enough to zoom into at a size.
    pub fn load(picture: &str, (width, height): (u32, u32)) -> Option<Self> {
        let path = gio::File::for_commandline_arg(picture).path()?;
        let (_, w, h) = Pixbuf::file_info(&path)?;
        let (w, h) = (f64::from(w), f64::from(h));
        let scale = (f64::from(width) / w).max(f64::from(height) / h) * SPARE;
        let size = |side: f64| (side * scale).ceil() as i32;
        Pixbuf::from_file_at_scale(path, size(w), size(h), false)
            .ok()
            .map(Self)
    }

    pub fn behind(&self, material: LockMaterial, dark: bool, (width, height): (u32, u32)) -> Image {
        let Look {
            zoom,
            blur,
            saturation,
            brightness,
        } = material.look(dark);
        let source = &self.0;
        let (target_width, target_height) = (width as i32, height as i32);
        let (width, height) = (source.width(), source.height());
        let scale =
            (width as f64 / target_width as f64).min(height as f64 / target_height as f64) / zoom;
        let pixels = source.read_pixel_bytes();
        let stride = source.rowstride() as usize;
        let channels = source.n_channels() as usize;
        let light = !dark && !matches!(material, LockMaterial::Rina | LockMaterial::Clear);
        let image = RgbaImage::from_fn(target_width as u32, target_height as u32, |x, y| {
            let row = ((y as i32 - target_height / 2) as f64 * scale + height as f64 / 2.) as usize;
            let column =
                ((x as i32 - target_width / 2) as f64 * scale + width as f64 / 2.) as usize;
            let i = row * stride + column * channels;
            let p = &pixels[i..];
            let gray = 0.213 * p[0] as f32 + 0.715 * p[1] as f32 + 0.072 * p[2] as f32;
            let channel = |c: u8| {
                let value = gray + (c as f32 - gray) * saturation;
                if light {
                    (value * 0.7 + 76.5) as u8
                } else {
                    (value * brightness) as u8
                }
            };
            Rgba([channel(p[0]), channel(p[1]), channel(p[2]), 255])
        });
        let mut image = if blur > 0. {
            fast_blur(&image, blur * target_height as f32)
        } else {
            image
        };
        if material == LockMaterial::Fluted {
            for (x, _, pixel) in image.enumerate_pixels_mut() {
                let rib = x * 56 % target_width as u32;
                for c in &mut pixel.0[..3] {
                    if rib < 56 {
                        *c = c.saturating_add(22);
                    } else if rib >= target_width as u32 - 56 {
                        *c = c.saturating_sub(24);
                    }
                }
            }
        }
        Image::from_premultiplied(image.width(), image.height(), image.into_raw())
    }
}
