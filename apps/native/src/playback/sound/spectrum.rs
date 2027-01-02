use std::f32::consts::TAU;
use std::sync::Arc;

use realfft::num_complex::Complex;
use realfft::{RealFftPlanner, RealToComplex};

use crate::playback::BANDS;

/// How many samples are looked at together.
const WINDOW: usize = 2048;

const LOWEST_HZ: f32 = 30.0;
const HIGHEST_HZ: f32 = 15_000.0;
const ATTACK_PER_SECOND: f32 = 22.0;
const RELEASE_PER_SECOND: f32 = 3.5;
const AT_REST: f32 = 0.004;
const SMOOTHING: f32 = 0.55;
const QUIETEST_DB: f32 = -88.0;
const LOUDEST_DB: f32 = -20.0;
const SPREAD: [f32; 5] = [1.0 / 16.0, 4.0 / 16.0, 6.0 / 16.0, 4.0 / 16.0, 1.0 / 16.0];
const SPREAD_PASSES: usize = 2;
const RANGES: [std::ops::Range<usize>; 3] = [0..10, 10..36, 36..BANDS];

/// How loud each pitch of a sound is, as an eye would follow it.
pub struct Spectrum {
    transform: Arc<dyn RealToComplex<f32>>,
    window: Vec<f32>,
    input: Vec<f32>,
    output: Vec<Complex<f32>>,
    scratch: Vec<Complex<f32>>,
    smoothed: Vec<f32>,
    rate: u32,
    /// The first bin of each band, and where the last one ends.
    edges: [usize; BANDS + 1],
    levels: [f32; BANDS],
}

impl Spectrum {
    pub fn new() -> Self {
        let transform = RealFftPlanner::new().plan_fft_forward(WINDOW);
        let blackman = |at: usize| {
            let turn = TAU * at as f32 / WINDOW as f32;
            0.42 - 0.5 * turn.cos() + 0.08 * (2.0 * turn).cos()
        };
        Self {
            window: (0..WINDOW).map(blackman).collect(),
            input: transform.make_input_vec(),
            output: transform.make_output_vec(),
            scratch: transform.make_scratch_vec(),
            smoothed: vec![0.0; WINDOW / 2],
            transform,
            rate: 0,
            edges: [0; BANDS + 1],
            levels: [0.0; BANDS],
        }
    }

    /// Takes in what is heard now, or silence, and says whether anything still shows.
    pub fn advance(
        &mut self,
        seconds: f32,
        hear: impl FnOnce(&mut [f32]) -> Option<u32>,
    ) -> ([u8; BANDS], [f32; 3], bool) {
        let targets = match hear(&mut self.input) {
            Some(rate) => self.hear(rate),
            None => [0.0; BANDS],
        };
        let rise = 1.0 - (-ATTACK_PER_SECOND * seconds).exp();
        let fall = 1.0 - (-RELEASE_PER_SECOND * seconds).exp();
        for (level, target) in self.levels.iter_mut().zip(targets) {
            *level += (target - *level) * if target > *level { rise } else { fall };
        }
        let energy = RANGES.map(|range| {
            let count = range.len() as f32;
            self.levels[range].iter().sum::<f32>() / count
        });
        let bands = self.levels.map(|level| (level * 255.0).round() as u8);
        let moving = self.levels.iter().any(|&level| level > AT_REST);
        (bands, energy, moving)
    }

    fn hear(&mut self, rate: u32) -> [f32; BANDS] {
        if self.rate != rate {
            self.rate = rate;
            self.edges = edges(rate);
        }
        for (sample, weight) in self.input.iter_mut().zip(&self.window) {
            *sample *= weight;
        }
        self.transform
            .process_with_scratch(&mut self.input, &mut self.output, &mut self.scratch)
            .expect("the buffers are made for it");
        for (smoothed, bin) in self.smoothed.iter_mut().zip(&self.output) {
            let loudness = bin.norm() / WINDOW as f32;
            *smoothed = SMOOTHING * *smoothed + (1.0 - SMOOTHING) * loudness;
        }
        let mut targets = std::array::from_fn(|band| self.loudness(band));
        for _ in 0..SPREAD_PASSES {
            let sharp = targets;
            targets = std::array::from_fn(|band| {
                (band..)
                    .zip(SPREAD)
                    .map(|(at, weight)| weight * sharp[at.saturating_sub(2).min(BANDS - 1)])
                    .sum()
            });
        }
        targets
    }

    fn loudness(&self, band: usize) -> f32 {
        let last = self.smoothed.len();
        let bins = self.edges[band].min(last)..self.edges[band + 1].min(last);
        let peak = self.smoothed[bins].iter().copied().fold(0.0, f32::max);
        let shown = (20.0 * peak.log10() - QUIETEST_DB) / (LOUDEST_DB - QUIETEST_DB);
        let tilt = 0.82 + 0.45 * band as f32 / BANDS as f32;
        (shown.clamp(0.0, 1.0).powf(1.35) * tilt).min(1.0)
    }
}

fn edges(rate: u32) -> [usize; BANDS + 1] {
    let bin = rate as f32 / WINDOW as f32;
    let mut edges = [0; BANDS + 1];
    for band in 0..=BANDS {
        let hz = LOWEST_HZ * (HIGHEST_HZ / LOWEST_HZ).powf(band as f32 / BANDS as f32);
        let nearest = (hz / bin).round() as usize;
        edges[band] = match band {
            0 => nearest,
            _ => nearest.max(edges[band - 1] + 1),
        };
    }
    edges
}

#[cfg(test)]
mod tests {
    use super::*;

    const HIGH_HZ: f32 = 3000.0;

    #[test]
    fn a_tone_stands_out_in_its_band() {
        let mut spectrum = Spectrum::new();
        let (mut bands, mut energy) = ([0; BANDS], [0.0; 3]);
        for _ in 0..60 {
            (bands, energy, _) = spectrum.advance(1.0 / 60.0, |samples| {
                for (at, sample) in samples.iter_mut().enumerate() {
                    *sample = 0.5 * (TAU * HIGH_HZ * at as f32 / 48_000.0).sin();
                }
                Some(48_000)
            });
        }
        let loudest = (0..BANDS).max_by_key(|&band| bands[band]).unwrap();
        let expected = BANDS as f32 * (HIGH_HZ / LOWEST_HZ).ln() / (HIGHEST_HZ / LOWEST_HZ).ln();
        assert!(
            loudest.abs_diff(expected as usize) <= 1,
            "{loudest} {bands:?}"
        );
        assert!(energy[2] > energy[0] && energy[2] > energy[1]);
        for _ in 0..240 {
            (_, _, _) = spectrum.advance(1.0 / 60.0, |_| None);
        }
        assert!(!spectrum.advance(1.0 / 60.0, |_| None).2);
    }
}
