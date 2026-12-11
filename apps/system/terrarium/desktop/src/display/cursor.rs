//! The machine's own pointer picture, which the page shows as the cursor
//! over the screen instead of the machine drawing it into its frames.

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde::Serialize;
use specta::Type;

#[derive(Clone, Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Cursor {
    /// A PNG as a `data:` URL.
    pub picture: String,
    pub width: u32,
    pub height: u32,
    pub hot_x: i32,
    pub hot_y: i32,
}

/// QEMU's pointer: native-endian ARGB words, which are BGRA bytes here.
pub fn picture(width: i32, height: i32, hot_x: i32, hot_y: i32, argb: &[u8]) -> Option<Cursor> {
    let (width, height) = (u32::try_from(width).ok()?, u32::try_from(height).ok()?);
    let pixels = argb.get(..(width * height * 4) as usize)?;
    let rgba: Vec<u8> = pixels
        .as_chunks::<4>()
        .0
        .iter()
        .flat_map(|&[blue, green, red, alpha]| [red, green, blue, alpha])
        .collect();
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder
        .write_header()
        .and_then(|mut writer| writer.write_image_data(&rgba))
        .ok()?;
    Some(Cursor {
        picture: format!("data:image/png;base64,{}", STANDARD.encode(png)),
        width,
        height,
        hot_x,
        hot_y,
    })
}
