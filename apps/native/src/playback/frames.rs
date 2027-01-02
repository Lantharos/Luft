use std::sync::{Arc, Mutex, MutexGuard};

use adler::{App, Image};
use gstreamer as gst;
use gstreamer::prelude::*;
use gstreamer_app::{AppSink, AppSinkCallbacks};
use gstreamer_video::VideoInfo;

use crate::video::{caps, image};

#[derive(Default)]
struct Screen {
    shape: Option<(u32, u32)>,
    sideways: bool,
    /// Frames wait here until the right place in the file is reached.
    held: Option<Image>,
    shown: bool,
    came: bool,
}

/// Brings a pipeline's pictures to a frame of the interface.
#[derive(Clone)]
pub struct Frames {
    app: App,
    name: &'static str,
    screen: Arc<Mutex<Screen>>,
}

impl Frames {
    pub fn new(app: App, name: &'static str) -> Self {
        Self {
            app,
            name,
            screen: Arc::default(),
        }
    }

    fn screen(&self) -> MutexGuard<'_, Screen> {
        self.screen.lock().expect("nothing panics while holding it")
    }

    /// Shows what comes from now on, and what came last.
    pub fn show(&self) {
        let mut screen = self.screen();
        screen.shown = true;
        if let Some(image) = screen.held.take() {
            self.app.frame(self.name, Some(image));
        }
    }

    pub fn clear(&self) {
        self.app.frame(self.name, None);
    }

    /// Whether anything was decoded yet.
    pub fn came(&self) -> bool {
        self.screen().came
    }

    /// The shape the video is meant to be seen in.
    pub fn size(&self) -> Option<(u32, u32)> {
        let screen = self.screen();
        let (width, height) = screen.shape?;
        Some(if screen.sideways {
            (height, width)
        } else {
            (width, height)
        })
    }

    fn take(&self, sample: gst::Sample) -> Result<gst::FlowSuccess, gst::FlowError> {
        let image = image(sample)?;
        let mut screen = self.screen();
        screen.came = true;
        if screen.shown {
            self.app.frame(self.name, Some(image));
        } else {
            screen.held = Some(image);
        }
        Ok(gst::FlowSuccess::Ok)
    }

    fn follow(&self, event: &gst::Event) {
        match event.view() {
            gst::EventView::Caps(caps) => {
                let Ok(info) = VideoInfo::from_caps(caps.caps()) else {
                    return;
                };
                let (wide, tall) = (info.par().numer() as u32, info.par().denom() as u32);
                self.screen().shape = Some(if wide >= tall {
                    (info.width() * wide / tall, info.height())
                } else {
                    (info.width(), info.height() * tall / wide)
                });
            }
            gst::EventView::Tag(tags) => {
                if let Some(turned) = tags.tag().get::<gst::tags::ImageOrientation>() {
                    let turned = turned.get();
                    self.screen().sideways = turned.ends_with("90") || turned.ends_with("270");
                }
            }
            _ => {}
        }
    }

    pub fn sink(&self) -> AppSink {
        let (first, next, events) = (self.clone(), self.clone(), self.clone());
        let sink = AppSink::builder()
            .caps(&caps(1280, 800))
            .sync(true)
            .qos(true)
            .max_lateness(40_000_000)
            .max_buffers(1)
            .enable_last_sample(false)
            .wait_on_eos(false)
            .callbacks(
                AppSinkCallbacks::builder()
                    .new_preroll(move |sink| {
                        first.take(sink.pull_preroll().map_err(|_| gst::FlowError::Eos)?)
                    })
                    .new_sample(move |sink| {
                        next.take(sink.pull_sample().map_err(|_| gst::FlowError::Eos)?)
                    })
                    .build(),
            )
            .build();
        let pad = sink.static_pad("sink").expect("sinks have a pad");
        pad.add_probe(gst::PadProbeType::EVENT_DOWNSTREAM, move |_, info| {
            if let Some(event) = info.event() {
                events.follow(event);
            }
            gst::PadProbeReturn::Ok
        });
        sink
    }
}
