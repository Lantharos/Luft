use std::collections::VecDeque;
use std::time::Duration;

use anyhow::Result;

use super::RATE;
use super::voice::{FRAME, Voice};

const fn frames(milliseconds: usize) -> usize {
    milliseconds * RATE / 1000 / FRAME
}

const PAUSE_FRAMES: usize = frames(600);
const LONGEST_FRAMES: usize = frames(25_000);
const CUT_SEARCH_FRAMES: usize = frames(3_000);
const KEPT_AROUND_SPEECH: usize = frames(300);
const SHORTEST_SPEECH: usize = frames(160);
const SPEECH_STARTS: f32 = 0.5;
const SPEECH_GOES_ON: f32 = 0.35;

struct Pauses {
    audio: Vec<f32>,
    loudness: Vec<f32>,
    speech: Vec<bool>,
    speaking: bool,
    heard: bool,
    quiet: usize,
    spoken: bool,
    since_speech: usize,
    closed: VecDeque<Vec<f32>>,
}

impl Pauses {
    fn new() -> Self {
        Self {
            audio: Vec::new(),
            loudness: Vec::new(),
            speech: Vec::new(),
            speaking: false,
            heard: false,
            quiet: 0,
            spoken: false,
            since_speech: 0,
            closed: VecDeque::new(),
        }
    }

    fn push_with(
        &mut self,
        samples: &[f32],
        mut hear: impl FnMut(&[f32]) -> Result<f32>,
    ) -> Result<()> {
        self.audio.extend_from_slice(samples);
        while (self.loudness.len() + 1) * FRAME <= self.audio.len() {
            let start = self.loudness.len() * FRAME;
            let frame = &self.audio[start..start + FRAME];
            let loudness = frame.iter().map(|sample| sample * sample).sum::<f32>() / FRAME as f32;
            let likely = hear(frame)?;
            self.listen(likely, loudness);
        }
        Ok(())
    }

    fn listen(&mut self, likely: f32, loudness: f32) {
        self.speaking = likely
            >= if self.speaking {
                SPEECH_GOES_ON
            } else {
                SPEECH_STARTS
            };
        self.loudness.push(loudness);
        self.speech.push(self.speaking);
        if self.speaking {
            self.heard = true;
            self.spoken = true;
            self.quiet = 0;
            self.since_speech = 0;
        } else {
            self.quiet += 1;
            self.since_speech += 1;
        }
        if self.heard && self.quiet >= PAUSE_FRAMES {
            self.close(self.loudness.len() - self.quiet / 2);
        } else if self.loudness.len() >= LONGEST_FRAMES {
            self.close(self.quietest_recent_frame());
        }
    }

    fn quietest_recent_frame(&self) -> usize {
        let start = self.loudness.len() - CUT_SEARCH_FRAMES;
        (start..self.loudness.len())
            .min_by(|a, b| self.loudness[*a].total_cmp(&self.loudness[*b]))
            .unwrap_or(self.loudness.len())
    }

    fn close(&mut self, frames: usize) {
        let speech: Vec<bool> = self.speech.drain(..frames).collect();
        let segment: Vec<f32> = self.audio.drain(..frames * FRAME).collect();
        self.loudness.drain(..frames);
        self.closed.extend(trim(&segment, &speech));
        self.heard = self.speech.contains(&true);
        self.quiet = self
            .speech
            .iter()
            .rev()
            .take_while(|speech| !**speech)
            .count();
    }

    fn spoken(&self) -> bool {
        self.spoken
    }

    fn quiet_for(&self) -> Duration {
        Duration::from_secs_f64((self.since_speech * FRAME) as f64 / RATE as f64)
    }

    fn take_closed(&mut self) -> Option<Vec<f32>> {
        self.closed.pop_front()
    }

    fn open(&self) -> Option<&[f32]> {
        let first = self.speech.iter().position(|speech| *speech)?;
        Some(&self.audio[first.saturating_sub(KEPT_AROUND_SPEECH) * FRAME..])
    }

    fn finish(mut self) -> Vec<Vec<f32>> {
        self.closed.extend(trim(&self.audio, &self.speech));
        self.closed.into()
    }
}

pub struct Segmenter {
    voice: Voice,
    pauses: Pauses,
}

impl Segmenter {
    pub fn new(voice: Voice) -> Self {
        Self {
            voice,
            pauses: Pauses::new(),
        }
    }

    pub fn push(&mut self, samples: &[f32]) -> Result<()> {
        let voice = &mut self.voice;
        self.pauses.push_with(samples, |frame| voice.hear(frame))
    }

    pub fn spoken(&self) -> bool {
        self.pauses.spoken()
    }

    pub fn quiet_for(&self) -> Duration {
        self.pauses.quiet_for()
    }

    pub fn take_closed(&mut self) -> Option<Vec<f32>> {
        self.pauses.take_closed()
    }

    pub fn open(&self) -> Option<&[f32]> {
        self.pauses.open()
    }

    pub fn finish(self) -> Vec<Vec<f32>> {
        self.pauses.finish()
    }
}

fn trim(audio: &[f32], speech: &[bool]) -> Option<Vec<f32>> {
    if speech.iter().filter(|speech| **speech).count() < SHORTEST_SPEECH {
        return None;
    }
    let first = speech.iter().position(|speech| *speech)?;
    let last = speech.iter().rposition(|speech| *speech)?;
    let start = first.saturating_sub(KEPT_AROUND_SPEECH) * FRAME;
    let end = ((last + 1 + KEPT_AROUND_SPEECH) * FRAME).min(audio.len());
    Some(audio[start..end].to_vec())
}

#[cfg(test)]
mod tests;
