use std::collections::VecDeque;
use std::f32::consts::FRAC_1_SQRT_2;
use std::sync::{Arc, Mutex, MutexGuard};

use gstreamer as gst;
use gstreamer::ClockTime;
use gstreamer::prelude::*;

/// Sound is ready this long before it is heard, at most.
const KEPT: ClockTime = ClockTime::from_seconds(3);

/// Sound that is heard between two running times.
struct Piece {
    start: ClockTime,
    end: ClockTime,
    buffer: gst::Buffer,
}

#[derive(Default)]
struct Heard {
    rate: u32,
    channels: usize,
    segment: Option<gst::FormattedSegment<ClockTime>>,
    pieces: VecDeque<Piece>,
}

impl Heard {
    fn format(&mut self, caps: &gst::CapsRef) -> Option<()> {
        let format = caps.structure(0)?;
        self.rate = format.get::<i32>("rate").ok()?.try_into().ok()?;
        self.channels = format.get::<i32>("channels").ok()?.try_into().ok()?;
        self.pieces.clear();
        Some(())
    }

    fn take(&mut self, buffer: &gst::Buffer) -> Option<()> {
        let start = self.segment.as_ref()?.to_running_time(buffer.pts()?)?;
        let end = start + buffer.duration()?;
        self.pieces.push_back(Piece {
            start,
            end,
            buffer: buffer.clone(),
        });
        while self.pieces.front().is_some_and(|old| old.end + KEPT < end) {
            self.pieces.pop_front();
        }
        Some(())
    }
}

/// Mixes surround sound down the way browsers do.
fn together(frame: &[[u8; 4]]) -> f32 {
    let at = |channel: usize| f32::from_ne_bytes(frame[channel]);
    match frame.len() {
        6 => FRAC_1_SQRT_2 * (at(0) + at(1)) + at(2) + 0.5 * (at(4) + at(5)),
        count => (0..count).map(at).sum::<f32>() / count as f32,
    }
}

/// Listens in on the sound on its way out.
#[derive(Clone, Default)]
pub struct Tap(Arc<Mutex<Heard>>);

impl Tap {
    fn heard(&self) -> MutexGuard<'_, Heard> {
        self.0.lock().expect("nothing panics while holding it")
    }

    pub(super) fn follow(&self, pad: &gst::Pad) {
        let tap = self.clone();
        let kinds = gst::PadProbeType::BUFFER
            | gst::PadProbeType::EVENT_DOWNSTREAM
            | gst::PadProbeType::EVENT_FLUSH;
        pad.add_probe(kinds, move |_, info| {
            match &info.data {
                Some(gst::PadProbeData::Buffer(buffer)) => {
                    tap.heard().take(buffer);
                }
                Some(gst::PadProbeData::Event(event)) => match event.view() {
                    gst::EventView::Caps(caps) => {
                        tap.heard().format(caps.caps());
                    }
                    gst::EventView::Segment(segment) => {
                        tap.heard().segment = segment.segment().downcast_ref().cloned();
                    }
                    gst::EventView::FlushStop(_) => tap.heard().pieces.clear(),
                    _ => {}
                },
                _ => {}
            }
            gst::PadProbeReturn::Ok
        });
    }

    /// Fills `samples` with the sound up to the running time `now`, and gives its rate.
    pub fn read(&self, now: ClockTime, samples: &mut [f32]) -> Option<u32> {
        let heard = self.heard();
        let count = |time: ClockTime| {
            (time.nseconds() as f64 * f64::from(heard.rate) / 1e9).round() as usize
        };
        samples.fill(0.0);
        let mut found = None;
        for piece in heard.pieces.iter().filter(|piece| piece.start < now) {
            let place = samples.len() as isize - count(now - piece.start) as isize;
            let bytes = piece.buffer.map_readable().ok()?;
            let (floats, _) = bytes.as_chunks();
            let skipped = place.min(0).unsigned_abs();
            if skipped * heard.channels >= floats.len() {
                continue;
            }
            let frames = floats.chunks_exact(heard.channels).skip(skipped);
            for (sample, frame) in samples[place.max(0) as usize..].iter_mut().zip(frames) {
                *sample = together(frame);
            }
            found = Some(heard.rate);
        }
        found
    }
}
