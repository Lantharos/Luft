use std::path::Path;
use std::sync::{Arc, Weak};

use gstreamer as gst;
use gstreamer::{ClockTime, State, prelude::*};
use gstreamer_app::AppSink;

use super::sound;

/// The loudest of this many samples is kept until the length of the song is known.
const GRAIN: usize = 512;
/// How long a song may take to open, and to go on.
const OPENS: ClockTime = ClockTime::from_seconds(5);
const PATIENCE: ClockTime = ClockTime::from_mseconds(250);

/// The loudest moments of a song, `count` of them from 0 to 1, for drawing its waveform. Reading
/// stops when nobody waits for it anymore.
pub async fn peaks(path: &Path, count: usize) -> Option<Vec<f32>> {
    let uri = gst::glib::filename_to_uri(path, None).ok()?;
    let waiting = Arc::new(());
    let wanted = Arc::downgrade(&waiting);
    let grains = adler::blocking(move || read(&uri, &wanted)).await?;
    (!grains.is_empty()).then(|| gather(&grains, count))
}

fn read(uri: &str, wanted: &Weak<()>) -> Option<Vec<f32>> {
    gst::init().ok()?;
    let mut caps = sound::caps();
    caps.make_mut().set("channels", 1);
    let sink = AppSink::builder().caps(&caps).sync(false).build();
    let pipeline = gst::ElementFactory::make("playbin3")
        .property("uri", uri)
        .property("audio-sink", &sink)
        .property_from_str("flags", "audio")
        .build()
        .ok()?;
    let grains = pipeline
        .set_state(State::Playing)
        .and_then(|_| pipeline.state(OPENS).0)
        .ok()
        .and_then(|_| collect(&pipeline.bus()?, &sink, wanted));
    let _ = pipeline.set_state(State::Null);
    grains
}

fn collect(bus: &gst::Bus, sink: &AppSink, wanted: &Weak<()>) -> Option<Vec<f32>> {
    let mut grains = Vec::new();
    let (mut loudest, mut heard) = (0.0_f32, 0);
    while wanted.strong_count() > 0 {
        let Some(sample) = sink.try_pull_sample(PATIENCE) else {
            if sink.is_eos() {
                return Some(grains);
            }
            bus.pop_filtered(&[gst::MessageType::Error])
                .is_none()
                .then_some(())?;
            continue;
        };
        let bytes = sample.buffer()?.map_readable().ok()?;
        for &sample in bytes.as_chunks().0 {
            loudest = loudest.max(f32::from_ne_bytes(sample).abs());
            heard += 1;
            if heard == GRAIN {
                grains.push(loudest);
                (loudest, heard) = (0.0, 0);
            }
        }
    }
    None
}

fn gather(grains: &[f32], count: usize) -> Vec<f32> {
    let place = |peak: usize| peak * grains.len() / count;
    (0..count)
        .map(|peak| {
            let from = place(peak);
            let until = place(peak + 1).max(from + 1);
            let loudest = grains[from..until].iter().copied().fold(0.0, f32::max);
            loudest.min(1.0)
        })
        .collect()
}
