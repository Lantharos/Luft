use std::path::Path;

use image::{ImageReader, imageops::FilterType};

type Rgb = [f32; 3];
/// Hue in degrees, saturation and lightness.
type Hsl = [f32; 3];

/// How many colours a cover is told by.
const COLORS: usize = 4;
const SAMPLE: u32 = 32;
const CLUSTERS: usize = 6;
const ROUNDS: usize = 6;
/// Neither black nor white says much about a cover.
const LIGHTNESS: [f32; 2] = [0.32, 0.68];

/// The colours that stand out on a cover, from 0 to 1, the most telling one first.
pub fn palette(cover: &Path) -> Option<[Rgb; COLORS]> {
    let picture = ImageReader::open(cover)
        .ok()?
        .with_guessed_format()
        .ok()?
        .decode()
        .ok()?;
    let small = picture
        .resize_exact(SAMPLE, SAMPLE, FilterType::Triangle)
        .to_rgb32f();
    Some(dominant(
        small.pixels().map(|pixel| pixel.0).collect::<Vec<_>>(),
    ))
}

fn dominant(mut pixels: Vec<Rgb>) -> [Rgb; COLORS] {
    pixels.sort_by(|a, b| luma(a).total_cmp(&luma(b)));
    let mut centers: [Rgb; CLUSTERS] =
        std::array::from_fn(|index| pixels[(2 * index + 1) * pixels.len() / (2 * CLUSTERS)]);
    let mut counts = [0.0; CLUSTERS];
    for _ in 0..ROUNDS {
        counts = [0.0; CLUSTERS];
        let mut sums = [[0.0; 3]; CLUSTERS];
        for pixel in &pixels {
            let nearest = closest(&centers, pixel);
            counts[nearest] += 1.0;
            for (sum, value) in sums[nearest].iter_mut().zip(pixel) {
                *sum += value;
            }
        }
        for ((center, sum), count) in centers.iter_mut().zip(sums).zip(counts) {
            if count > 0.0 {
                *center = sum.map(|value| value / count);
            }
        }
    }
    let mut ranked: Vec<(Hsl, f32)> = centers
        .iter()
        .zip(counts)
        .filter(|(_, count)| *count > 0.0)
        .map(|(center, count)| {
            let color = to_hsl(*center);
            (color, vividness(color, count))
        })
        .collect();
    ranked.sort_by(|(_, a), (_, b)| b.total_cmp(a));
    std::array::from_fn(|index| {
        let ([hue, saturation, lightness], _) = ranked[index % ranked.len()];
        from_hsl([
            hue,
            (saturation * 1.15).min(1.0),
            lightness.clamp(LIGHTNESS[0], LIGHTNESS[1]),
        ])
    })
}

fn vividness([_, saturation, lightness]: Hsl, count: f32) -> f32 {
    count * (0.05 + saturation * saturation) * (1.0 - (lightness - 0.5).abs())
}

fn closest(centers: &[Rgb], pixel: &Rgb) -> usize {
    let distance = |center: &Rgb| -> f32 {
        center
            .iter()
            .zip(pixel)
            .map(|(a, b)| (a - b) * (a - b))
            .sum()
    };
    (0..centers.len())
        .min_by(|a, b| distance(&centers[*a]).total_cmp(&distance(&centers[*b])))
        .expect("there are always clusters")
}

fn luma([red, green, blue]: &Rgb) -> f32 {
    0.2126 * red + 0.7152 * green + 0.0722 * blue
}

fn to_hsl([red, green, blue]: Rgb) -> Hsl {
    let high = red.max(green).max(blue);
    let low = red.min(green).min(blue);
    let lightness = (high + low) / 2.0;
    let chroma = high - low;
    if chroma == 0.0 {
        return [0.0, 0.0, lightness];
    }
    let sector = if high == red {
        ((green - blue) / chroma).rem_euclid(6.0)
    } else if high == green {
        (blue - red) / chroma + 2.0
    } else {
        (red - green) / chroma + 4.0
    };
    let saturation = chroma / (1.0 - (2.0 * lightness - 1.0).abs());
    [sector * 60.0, saturation, lightness]
}

fn from_hsl([hue, saturation, lightness]: Hsl) -> Rgb {
    let chroma = (1.0 - (2.0 * lightness - 1.0).abs()) * saturation;
    let channel = |offset: f32| {
        let turn = (offset + hue / 30.0) % 12.0;
        lightness - chroma / 2.0 * (turn - 3.0).min(9.0 - turn).clamp(-1.0, 1.0)
    };
    [channel(0.0), channel(8.0), channel(4.0)]
}
