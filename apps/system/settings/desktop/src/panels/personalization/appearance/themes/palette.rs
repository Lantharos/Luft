use std::f64::consts::PI;
use std::path::Path;

use image::imageops::FilterType;

use super::super::wallpaper::thumbnail::preview;

const GRID: u32 = 16;
const ACCENT_LIGHTNESS: f64 = 0.72;
const HUE_BINS: usize = 36;
const HUE_WINDOW: f64 = 18.0;
const MIN_LIGHTNESS: f64 = 0.25;
const MIN_CHROMA: f64 = 0.035;
const MIN_VIVID_SHARE: f64 = 0.05;
const IGNORED_TOP: f64 = 0.4;
const CHROMA_FLOOR: f64 = 0.07;
const CHROMA_CEILING: f64 = 0.2;
const BRIGHT: f64 = 0.62;

type Rgb = [u8; 3];
type Oklch = [f64; 3];

pub struct Palette {
    pub accent: Option<String>,
    pub bright: bool,
}

struct Sample {
    color: Oklch,
    weight: f64,
}

pub fn of(wallpaper: &Path) -> Result<Palette, String> {
    let picture = image::open(preview(wallpaper)?)
        .map_err(|error| error.to_string())?
        .resize_exact(GRID, GRID, FilterType::Triangle)
        .into_rgb8();
    let samples: Vec<Sample> = picture
        .enumerate_pixels()
        .map(|(_, row, pixel)| Sample {
            color: oklch(pixel.0),
            weight: toward_taskbar(row),
        })
        .collect();
    let lightness =
        picture.pixels().map(|pixel| oklch(pixel.0)[0]).sum::<f64>() / f64::from(GRID * GRID);
    Ok(Palette {
        accent: accent(&samples).map(hex),
        bright: lightness > BRIGHT,
    })
}

fn toward_taskbar(row: u32) -> f64 {
    let depth = (f64::from(row) + 0.5) / f64::from(GRID);
    ((depth - IGNORED_TOP) / (1.0 - IGNORED_TOP)).max(0.0)
}

fn accent(samples: &[Sample]) -> Option<Rgb> {
    let lit: Vec<&Sample> = samples
        .iter()
        .filter(|sample| sample.weight > 0.0 && sample.color[0] >= MIN_LIGHTNESS)
        .collect();
    let vivid: Vec<&Sample> = lit
        .iter()
        .copied()
        .filter(|sample| sample.color[1] >= MIN_CHROMA)
        .collect();
    let weight = |samples: &[&Sample]| samples.iter().map(|sample| sample.weight).sum::<f64>();
    if vivid.is_empty() || weight(&vivid) <= weight(&lit) * MIN_VIVID_SHARE {
        return None;
    }
    let center = dominant_hue(&vivid);
    let (mut a, mut b, mut chroma, mut total) = (0.0, 0.0, 0.0, 0.0);
    for sample in vivid {
        let [_, sample_chroma, hue] = sample.color;
        if hue_distance(hue, center) > HUE_WINDOW {
            continue;
        }
        let weight = sample_chroma * sample_chroma * sample.weight;
        let radians = hue * PI / 180.0;
        a += sample_chroma * radians.cos() * weight;
        b += sample_chroma * radians.sin() * weight;
        chroma += sample_chroma * weight;
        total += weight;
    }
    let chroma = (chroma / total).clamp(CHROMA_FLOOR, CHROMA_CEILING);
    Some(from_oklch([ACCENT_LIGHTNESS, chroma, hue_of(a, b)]))
}

fn dominant_hue(samples: &[&Sample]) -> f64 {
    let mut scores = [0.0; HUE_BINS];
    for sample in samples {
        let [_, chroma, hue] = sample.color;
        scores[(hue / 360.0 * HUE_BINS as f64) as usize % HUE_BINS] +=
            chroma * chroma * sample.weight;
    }
    let smoothed = |bin: usize| {
        scores[bin] + 0.5 * (scores[(bin + HUE_BINS - 1) % HUE_BINS] + scores[(bin + 1) % HUE_BINS])
    };
    let best = (0..HUE_BINS)
        .max_by(|first, second| smoothed(*first).total_cmp(&smoothed(*second)))
        .unwrap_or_default();
    (best as f64 + 0.5) * 360.0 / HUE_BINS as f64
}

fn hue_distance(first: f64, second: f64) -> f64 {
    let difference = (first - second).abs() % 360.0;
    difference.min(360.0 - difference)
}

fn hue_of(a: f64, b: f64) -> f64 {
    (b.atan2(a) * 180.0 / PI + 360.0) % 360.0
}

fn to_linear(channel: u8) -> f64 {
    let value = f64::from(channel) / 255.0;
    if value <= 0.04045 {
        value / 12.92
    } else {
        ((value + 0.055) / 1.055).powf(2.4)
    }
}

fn from_linear(value: f64) -> u8 {
    let value = value.clamp(0.0, 1.0);
    let encoded = if value <= 0.003_130_8 {
        12.92 * value
    } else {
        1.055 * value.powf(1.0 / 2.4) - 0.055
    };
    (255.0 * encoded).round() as u8
}

fn oklch(rgb: Rgb) -> Oklch {
    let [r, g, b] = rgb.map(to_linear);
    let l = (0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b).cbrt();
    let m = (0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b).cbrt();
    let s = (0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b).cbrt();
    let lightness = 0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s;
    let a = 1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s;
    let b = 0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s;
    [lightness, a.hypot(b), hue_of(a, b)]
}

fn linear([lightness, chroma, hue]: Oklch) -> [f64; 3] {
    let radians = hue * PI / 180.0;
    let (a, b) = (chroma * radians.cos(), chroma * radians.sin());
    let l = (lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b).powi(3);
    let m = (lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b).powi(3);
    let s = (lightness - 0.089_484_177_5 * a - 1.291_485_548 * b).powi(3);
    [
        4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
        -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
        -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s,
    ]
}

fn in_gamut(channels: [f64; 3]) -> bool {
    channels
        .iter()
        .all(|channel| (-1e-4..=1.0 + 1e-4).contains(channel))
}

fn from_oklch([lightness, chroma, hue]: Oklch) -> Rgb {
    let (mut low, mut high) = (0.0, chroma);
    if !in_gamut(linear([lightness, chroma, hue])) {
        for _ in 0..20 {
            let middle = (low + high) / 2.0;
            if in_gamut(linear([lightness, middle, hue])) {
                low = middle;
            } else {
                high = middle;
            }
        }
        high = low;
    }
    linear([lightness, high, hue]).map(from_linear)
}

fn hex([red, green, blue]: Rgb) -> String {
    format!("#{red:02x}{green:02x}{blue:02x}")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn samples(color: Rgb) -> Vec<Sample> {
        (0..GRID)
            .map(|row| Sample {
                color: oklch(color),
                weight: toward_taskbar(row),
            })
            .collect()
    }

    #[test]
    fn grey_pictures_have_no_accent() {
        assert_eq!(accent(&samples([120, 120, 120])), None);
    }

    #[test]
    fn a_blue_picture_gets_a_blue_accent() {
        let [red, green, blue] = accent(&samples([30, 80, 200])).unwrap();
        assert!(blue > red && blue > green);
    }
}
