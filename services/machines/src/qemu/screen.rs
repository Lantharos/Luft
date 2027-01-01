//! Pictures of a machine's screen, from QEMU's screen dumps.

use std::path::Path;

use anyhow::{Context, Result, bail};
use fast_image_resize::images::Image;
use fast_image_resize::{PixelType, ResizeOptions, Resizer};
use image::ImageEncoder;
use image::codecs::png::{CompressionType, FilterType, PngEncoder};

pub const THUMBNAIL_WIDTH: u32 = 384;

pub struct Screen {
    pub width: u32,
    pub height: u32,
    pub rgb: Vec<u8>,
}

impl Screen {
    /// Whether nothing is on it, as when the machine turned its screen off.
    pub fn blank(&self) -> bool {
        self.rgb.iter().all(|&channel| channel == 0)
    }
}

fn field<'a>(fields: &mut impl Iterator<Item = &'a [u8]>) -> Result<u32> {
    let field = fields.next().context("The screen dump ended early")?;
    std::str::from_utf8(field)?
        .parse()
        .context("The screen dump's size couldn't be read")
}

/// Reads a binary PPM, the format QEMU dumps screens in. QEMU fills each of its rows up to a
/// multiple of four bytes.
pub fn read_ppm(data: &[u8]) -> Result<Screen> {
    let mut start = 0;
    let mut fields = Vec::with_capacity(4);
    while fields.len() < 4 {
        while data.get(start).is_some_and(u8::is_ascii_whitespace) {
            start += 1;
        }
        let end = start
            + data[start..]
                .iter()
                .position(u8::is_ascii_whitespace)
                .context("The screen dump ended early")?;
        fields.push(&data[start..end]);
        start = end;
    }
    let pixels = start + 1;
    let mut values = fields.into_iter();
    if values.next() != Some(b"P6".as_slice()) {
        bail!("The screen dump isn't a PPM");
    }
    let width = field(&mut values)?;
    let height = field(&mut values)?;
    if field(&mut values)? != 255 {
        bail!("The screen dump's colours aren't 8 bits");
    }
    let row = width as usize * 3;
    let rgb = data
        .get(pixels..pixels + row.next_multiple_of(4) * height as usize)
        .context("The screen dump ended early")?
        .chunks_exact(row.next_multiple_of(4))
        .flat_map(|padded| &padded[..row])
        .copied()
        .collect();
    Ok(Screen { width, height, rgb })
}

pub fn read(file: &Path) -> Result<Screen> {
    read_ppm(&std::fs::read(file)?)
}

pub fn png_size(png: &[u8]) -> Result<(u32, u32)> {
    let field = |at: usize| {
        png.get(at..at + 4)
            .map(|bytes| u32::from_be_bytes(bytes.try_into().expect("four bytes")))
            .context("The screenshot ended early")
    };
    Ok((field(16)?, field(20)?))
}

pub fn png(screen: &Screen, fast: bool) -> Vec<u8> {
    let mut encoded = Vec::new();
    let (compression, filter) = if fast {
        (CompressionType::Fast, FilterType::Sub)
    } else {
        (CompressionType::Default, FilterType::Adaptive)
    };
    PngEncoder::new_with_quality(&mut encoded, compression, filter)
        .write_image(
            &screen.rgb,
            screen.width,
            screen.height,
            image::ExtendedColorType::Rgb8,
        )
        .expect("writing a PNG to memory works");
    encoded
}

pub fn shrink(screen: &Screen, width: u32) -> Result<Screen> {
    if screen.width <= width {
        return Ok(Screen {
            width: screen.width,
            height: screen.height,
            rgb: screen.rgb.clone(),
        });
    }
    let height =
        (u64::from(screen.height) * u64::from(width) / u64::from(screen.width)).max(1) as u32;
    let mut pixels = screen.rgb.clone();
    let source = Image::from_slice_u8(screen.width, screen.height, &mut pixels, PixelType::U8x3)?;
    let mut target = Image::new(width, height, PixelType::U8x3);
    Resizer::new().resize(&source, &mut target, &ResizeOptions::new())?;
    Ok(Screen {
        width,
        height,
        rgb: target.into_vec(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rows_lose_what_fills_them_up_to_four_bytes() {
        let mut data = b"P6\n2 2\n255\n".to_vec();
        data.extend([255, 0, 0, 0, 0, 255, 9, 9]);
        data.extend([0, 255, 0, 1, 2, 3, 9, 9]);
        let screen = read_ppm(&data).unwrap();
        assert_eq!((screen.width, screen.height), (2, 2));
        assert_eq!(screen.rgb, [255, 0, 0, 0, 0, 255, 0, 255, 0, 1, 2, 3]);
    }

    #[test]
    fn a_short_dump_is_refused() {
        assert!(read_ppm(b"P6\n2 2\n255\n\0\0\0").is_err());
    }
}
