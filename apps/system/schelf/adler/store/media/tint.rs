use std::path::Path;

use adler::shell::Image;
use color::{Oklch, OpaqueColor, Srgb};

const SIZE: u32 = 48;
const SAMPLES: usize = 4096;
const BINS: usize = 36;
const OPAQUE: u8 = 200;
const COLOURFUL: f32 = 0.05;
const ENOUGH: f32 = 0.06;

/// The hue an icon is mostly painted in, or nothing for one that’s black, white or grey.
pub fn hue(icon: &Path) -> Option<f32> {
    let image = Image::open(icon, SIZE).ok()?;
    let pixels = image.pixels.as_chunks::<4>().0;
    let mut weights = [0_f32; BINS];
    let (mut painted, mut colourful) = (0_f32, 0_f32);
    for [red, green, blue, alpha] in pixels.iter().step_by(pixels.len().div_ceil(SAMPLES)) {
        if *alpha < OPAQUE {
            continue;
        }
        painted += 1.0;
        let [_, chroma, hue] = OpaqueColor::<Srgb>::from_rgb8(*red, *green, *blue)
            .convert::<Oklch>()
            .components;
        if chroma >= COLOURFUL {
            colourful += 1.0;
            weights[(hue.rem_euclid(360.0) / 360.0 * BINS as f32) as usize % BINS] += chroma;
        }
    }
    if colourful < painted * ENOUGH || colourful == 0.0 {
        return None;
    }
    let around = |bin: usize| {
        weights[bin] + (weights[(bin + 1) % BINS] + weights[(bin + BINS - 1) % BINS]) / 2.0
    };
    let bin = (0..BINS).max_by(|&a, &b| around(a).total_cmp(&around(b)))?;
    Some((bin as f32 + 0.5) * 360.0 / BINS as f32)
}
