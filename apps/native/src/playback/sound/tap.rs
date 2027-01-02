use std::collections::VecDeque;
use std::f32::consts::FRAC_1_SQRT_2;
use std::sync::{Arc, Mutex, MutexGuard};

use gstreamer as gst;
use gstreamer::ClockTime;
use gstreamer::prelude::*;

/// Sound is ready this long before it is heard, at most.
const KEPT_SECONDS: usize = 3;

#[derive(Default)]
struct Heard {
    on: bool,
    rate: u32,
    channels: usize,
    segment: Option<gst::FormattedSegment<ClockTime>>,
    /// Every channel together, up to `end`.
    samples: VecDeque<f32>,
    end: ClockTime,
}

impl Heard {
    fn format(&mut self, caps: &gst::CapsRef) -> Option<()> {
        let format = caps.structure(0)?;
        self.rate = format.get::<i32>("rate").ok()?.try_into().ok()?;
        self.channels = format.get::<i32>("channels").ok()?.try_into().ok()?;
        self.samples.clear();
        Some(())
    }

    fn take(&mut self, buffer: &gst::BufferRef) -> Option<()> {
        let start = self.segment.as_ref()?.to_running_time(buffer.pts()?)?;
        let end = start + buffer.duration()?;
        let bytes = buffer.map_readable().ok()?;
        let (floats, _) = bytes.as_chunks();
        if start.absdiff(self.end) > ClockTime::from_mseconds(20) {
            self.samples.clear();
        }
        self.samples
            .extend(floats.chunks_exact(self.channels).map(together));
        let most = self.rate as usize * KEPT_SECONDS;
        let over = self.samples.len().saturating_sub(most);
        self.samples.drain(..over);
        self.end = end;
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

    pub fn listen(&self, on: bool) {
        let mut heard = self.heard();
        heard.on = on;
        if !on {
            heard.samples = VecDeque::new();
        }
    }

    pub(super) fn follow(&self, pad: &gst::Pad) {
        let tap = self.clone();
        let kinds = gst::PadProbeType::BUFFER
            | gst::PadProbeType::EVENT_DOWNSTREAM
            | gst::PadProbeType::EVENT_FLUSH;
        pad.add_probe(kinds, move |_, info| {
            match &info.data {
                Some(gst::PadProbeData::Buffer(buffer)) => {
                    let mut heard = tap.heard();
                    if heard.on {
                        heard.take(buffer);
                    }
                }
                Some(gst::PadProbeData::Event(event)) => match event.view() {
                    gst::EventView::Caps(caps) => {
                        tap.heard().format(caps.caps());
                    }
                    gst::EventView::Segment(segment) => {
                        tap.heard().segment = segment.segment().downcast_ref().cloned();
                    }
                    gst::EventView::FlushStop(_) => tap.heard().samples.clear(),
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
        let ahead = heard.end.saturating_sub(now).nseconds();
        let ahead = (u128::from(ahead) * u128::from(heard.rate) / 1_000_000_000) as usize;
        let until = heard.samples.len().checked_sub(ahead)?;
        let from = until.checked_sub(samples.len())?;
        let (first, second) = heard.samples.as_slices();
        for (sample, place) in samples.iter_mut().zip(from..) {
            *sample = match place.checked_sub(first.len()) {
                None => first[place],
                Some(place) => second[place],
            };
        }
        Some(heard.rate)
    }
}
