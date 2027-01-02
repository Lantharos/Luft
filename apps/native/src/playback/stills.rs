use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, PoisonError};

use adler::Image;
use gstreamer as gst;
use gstreamer::{ClockTime, MessageView, SeekFlags, State, prelude::*};
use gstreamer_app::AppSink;
use gstreamer_video::VideoInfo;

use super::codecs;
use crate::video::image;

const PATIENCE: ClockTime = ClockTime::from_seconds(5);

/// A video that is only looked at, one moment at a time.
struct Paused {
    pipeline: gst::Element,
    sink: AppSink,
    /// How wide it is for its height.
    shape: f64,
    height: u32,
}

impl Paused {
    fn open(uri: &str) -> Option<Self> {
        let sink = AppSink::builder()
            .caps(&caps(None))
            .enable_last_sample(false)
            .build();
        let upright = gst::ElementFactory::make("videoflip")
            .property_from_str("video-direction", "auto")
            .build()
            .ok()?;
        let pipeline = gst::ElementFactory::make("playbin3")
            .property("uri", uri)
            .property("video-sink", &sink)
            .property("video-filter", &upright)
            .property_from_str("flags", "video")
            .build()
            .ok()?;
        pipeline.bus()?.set_sync_handler(|_, message| {
            if let MessageView::Error(error) = message.view() {
                codecs::give_up(error.src());
            }
            gst::BusSyncReply::Drop
        });
        let mut paused = Self {
            pipeline,
            sink,
            shape: 1.0,
            height: 0,
        };
        paused.pipeline.set_state(State::Paused).ok()?;
        paused.pipeline.state(PATIENCE).0.ok()?;
        let first = paused.sink.try_pull_preroll(PATIENCE)?;
        let info = VideoInfo::from_caps(first.caps()?).ok()?;
        paused.shape = f64::from(info.width()) / f64::from(info.height());
        Some(paused)
    }

    fn at(&mut self, millis: u64, height: u32) -> Option<Image> {
        if self.height != height {
            self.height = height;
            let width = (self.shape * f64::from(height)).round().max(1.0);
            self.sink
                .set_caps(Some(&caps(Some((width as i32, height as i32)))));
        }
        self.pipeline
            .seek_simple(
                SeekFlags::FLUSH | SeekFlags::ACCURATE,
                ClockTime::from_mseconds(millis),
            )
            .ok()?;
        image(self.sink.try_pull_preroll(PATIENCE)?).ok()
    }
}

impl Drop for Paused {
    fn drop(&mut self) {
        let _ = self.pipeline.set_state(State::Null);
    }
}

fn caps(size: Option<(i32, i32)>) -> gst::Caps {
    let caps = gst::Caps::builder("video/x-raw")
        .field("format", "RGBA")
        .field("pixel-aspect-ratio", gst::Fraction::new(1, 1));
    match size {
        Some((width, height)) => caps.field("width", width).field("height", height),
        None => caps,
    }
    .build()
}

struct Source {
    uri: String,
    paused: Mutex<Option<Paused>>,
    asked: AtomicU64,
}

impl Source {
    fn look(&self, asked: u64, millis: u64, height: u32) -> Option<Image> {
        let mut paused = self.paused.lock().unwrap_or_else(PoisonError::into_inner);
        for _ in 0..2 {
            if self.asked.load(Ordering::Relaxed) != asked {
                return None;
            }
            if paused.is_none() {
                *paused = Paused::open(&self.uri);
            }
            let image = paused.as_mut()?.at(millis, height);
            if image.is_some() {
                return image;
            }
            *paused = None;
        }
        None
    }
}

/// Stills of a video, for a strip or for hovering its timeline.
#[derive(Clone)]
pub struct Stills(Arc<Source>);

impl Stills {
    pub fn open(uri: &str) -> adler::Result<Self> {
        gst::init()?;
        Ok(Self(Arc::new(Source {
            uri: uri.to_owned(),
            paused: Mutex::default(),
            asked: AtomicU64::default(),
        })))
    }

    /// What is seen at a moment. Nothing when another one was asked for meanwhile, so ask for the
    /// stills of a strip one after the other.
    pub async fn at(&self, millis: u64, height: u32) -> Option<Image> {
        let source = self.0.clone();
        let asked = source.asked.fetch_add(1, Ordering::Relaxed) + 1;
        adler::blocking(move || source.look(asked, millis, height)).await
    }
}
