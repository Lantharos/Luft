use std::sync::{Arc, Mutex, MutexGuard};

use gstreamer as gst;
use gstreamer::{ClockTime, prelude::*};
use gstreamer_app::{AppSink, AppSinkCallbacks};

use super::super::frames::{self, Frames};
use super::super::sound::{self, Tap};
use super::super::subtitles::Cue;

/// The name of the messages that carry what is said.
const SAID: &str = "said";

/// What plays after the file that plays now.
#[derive(Clone, Default)]
pub struct Queue(Arc<Mutex<Coming>>);

#[derive(Default)]
struct Coming {
    next: Option<String>,
    /// What the pipeline already took from here.
    taken: Option<String>,
}

/// What took over from the file before.
pub enum Switch {
    To(String),
    /// Something that isn't wanted anymore.
    Away,
}

impl Queue {
    fn coming(&self) -> MutexGuard<'_, Coming> {
        self.0.lock().expect("nothing panics while holding it")
    }

    pub fn set(&self, uri: Option<&str>, pipeline: &gst::Element) {
        let mut coming = self.coming();
        coming.next = uri.map(str::to_owned);
        if coming.taken.is_some()
            && let Some(uri) = uri
        {
            coming.taken = coming.next.clone();
            pipeline.set_property("uri", uri);
        }
    }

    /// What just began, when it came from here.
    pub fn switch(&self) -> Option<Switch> {
        let mut coming = self.coming();
        let taken = coming.taken.take()?;
        Some(match coming.next.take() {
            Some(_) => Switch::To(taken),
            None => Switch::Away,
        })
    }

    /// Forgets what a pipeline took that is gone.
    pub fn take_back(&self) {
        self.coming().taken = None;
    }

    fn take(&self, pipeline: &gst::Element) {
        let mut coming = self.coming();
        if let Some(uri) = coming.next.clone() {
            pipeline.set_property("uri", &uri);
            coming.taken = Some(uri);
        }
    }
}

pub struct Parts<'a> {
    pub uri: &'a str,
    pub frames: Option<&'a Frames>,
    /// Whether frames may stay on the graphics card.
    pub card: bool,
    pub tap: &'a Tap,
    pub queue: &'a Queue,
    pub volume: f64,
    pub muted: bool,
}

pub fn build(parts: Parts<'_>) -> adler::Result<gst::Element> {
    let pipeline = gst::ElementFactory::make("playbin3")
        .property("uri", parts.uri)
        .property("audio-filter", sound::filter(parts.tap)?)
        .property("volume", parts.volume)
        .property("mute", parts.muted)
        .build()?;
    if let Some(frames) = parts.frames {
        pipeline.set_property_from_str("flags", "video+audio+text+soft-volume+deinterlace");
        pipeline.set_property("video-sink", frames.sink(parts.card));
        pipeline.set_property("text-sink", captions());
        if parts.card {
            pipeline.connect("element-setup", false, |values| {
                frames::prepare(&values[1].get().expect("the signal brings an element"));
                None
            });
        }
    } else {
        pipeline.set_property_from_str("flags", "audio+soft-volume");
    }
    let queue = parts.queue.clone();
    pipeline.connect("about-to-finish", false, move |values| {
        queue.take(&values[0].get().expect("the signal comes from a pipeline"));
        None
    });
    Ok(pipeline)
}

/// Reads subtitles as soon as they are known, and tells the bus about them.
fn captions() -> AppSink {
    AppSink::builder()
        .sync(false)
        .async_(false)
        .enable_last_sample(false)
        .callbacks(
            AppSinkCallbacks::builder()
                .new_sample(|sink| {
                    let sample = sink.pull_sample().map_err(|_| gst::FlowError::Eos)?;
                    if let Some(message) = said(&sample) {
                        let _ = sink.post_message(message.src(sink).build());
                    }
                    Ok(gst::FlowSuccess::Ok)
                })
                .build(),
        )
        .build()
}

fn said(sample: &gst::Sample) -> Option<gst::message::ApplicationBuilder<'static>> {
    if sample.caps()?.structure(0)?.name() != "text/x-raw" {
        return None;
    }
    let buffer = sample.buffer()?;
    let segment = sample.segment()?.downcast_ref::<ClockTime>()?;
    let start = segment.to_stream_time(buffer.pts()?)?;
    let bytes = buffer.map_readable().ok()?;
    let text = str::from_utf8(&bytes).ok()?.trim_end_matches('\0');
    Some(gst::message::Application::builder(
        gst::Structure::builder(SAID)
            .field("start", start.mseconds())
            .field("end", (start + buffer.duration()?).mseconds())
            .field("text", text)
            .build(),
    ))
}

/// What [`captions`] read, back from the bus.
pub fn cue(message: &gst::message::Application) -> Option<Cue> {
    let said = message.structure().filter(|said| said.name() == SAID)?;
    Cue::new(
        said.get("start").ok()?,
        said.get("end").ok()?,
        said.get("text").ok()?,
    )
}
