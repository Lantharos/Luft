use image::RgbaImage;
use moxcms::{ColorProfile, DataColorSpace, Layout, TransformOptions};
use rayon::prelude::*;

const ROWS: usize = 64;
/// Colours that tell whether a profile shows pictures any differently.
const SAMPLES: [[u8; 4]; 8] = [
    [255, 0, 0, 255],
    [0, 255, 0, 255],
    [0, 0, 255, 255],
    [200, 120, 60, 255],
    [60, 160, 110, 255],
    [128, 128, 128, 255],
    [32, 32, 32, 255],
    [255, 255, 255, 255],
];
const UNNOTICED: u8 = 1;

/// Turns the colours of a picture with a profile, such as Display P3, into those of the screen.
pub(super) fn to_screen(profile: &[u8], picture: &mut RgbaImage) {
    let Ok(profile) = ColorProfile::new_from_slice(profile) else {
        return;
    };
    if profile.color_space != DataColorSpace::Rgb {
        return;
    }
    let Ok(transform) = profile.create_transform_8bit(
        Layout::Rgba,
        &ColorProfile::new_srgb(),
        Layout::Rgba,
        TransformOptions::default(),
    ) else {
        return;
    };
    let samples = SAMPLES.as_flattened();
    let mut shown = [0; SAMPLES.len() * 4];
    let same = transform.transform(samples, &mut shown).is_ok()
        && samples
            .iter()
            .zip(&shown)
            .all(|(from, to)| from.abs_diff(*to) <= UNNOTICED);
    if same {
        return;
    }
    let row = picture.width() as usize * 4;
    picture.par_chunks_mut(row * ROWS).for_each_init(
        || vec![0; row * ROWS],
        |before, rows| {
            let before = &mut before[..rows.len()];
            before.copy_from_slice(rows);
            let _ = transform.transform(before, rows);
        },
    );
}
