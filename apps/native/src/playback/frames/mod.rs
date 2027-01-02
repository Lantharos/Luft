mod card;
mod cuda;
mod picture;

use std::sync::{Arc, Mutex, MutexGuard};

use adler::App;
use adler::video::{Video, VideoFrame, VideoTurn};
use gstreamer as gst;
use gstreamer::prelude::*;
use gstreamer_app::{AppSink, AppSinkCallbacks};
use gstreamer_video::VideoMeta;

use picture::{Looks, turn_of};

/// How late a frame may be and still be shown.
const LATENESS_NANOS: i64 = 40_000_000;
/// The name of the messages that say the graphics card can't show a decoder's frames.
const REFUSED: &str = "refused";

#[derive(Default)]
struct Screen {
    looks: Option<Looks>,
    turn: VideoTurn,
    video: Option<Video>,
    /// A frame waits here until the right place in the file is reached.
    held: Option<VideoFrame>,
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
        if let Some(frame) = screen.held.take() {
            self.app.frame(self.name, frame);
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
        let (width, height) = screen.looks.as_ref()?.shape();
        Some(if screen.turn.quarters % 2 == 1 {
            (height, width)
        } else {
            (width, height)
        })
    }

    fn take(&self, sample: &gst::Sample) -> Result<gst::FlowSuccess, gst::FlowError> {
        let buffer = sample.buffer_owned().ok_or(gst::FlowError::Error)?;
        let mut screen = self.screen();
        let looks = screen.looks.as_ref().ok_or(gst::FlowError::NotNegotiated)?;
        let picture = looks
            .picture(buffer, screen.turn)
            .ok_or(gst::FlowError::Error)?;
        let video = screen.video.as_ref().ok_or(gst::FlowError::Error)?;
        let frame = video.frame(picture);
        screen.came = true;
        if screen.shown {
            self.app.frame(self.name, frame);
        } else {
            screen.held = Some(frame);
        }
        Ok(gst::FlowSuccess::Ok)
    }

    fn follow(&self, event: &gst::Event) {
        match event.view() {
            gst::EventView::Caps(caps) => self.screen().looks = Looks::of(caps.caps()),
            gst::EventView::Tag(tags) => {
                if let Some(turned) = tags.tag().get::<gst::tags::ImageOrientation>() {
                    self.screen().turn = turn_of(turned.get());
                }
            }
            _ => {}
        }
    }

    /// Where a new pipeline leaves its pictures. Ones on the graphics card stay there unless it
    /// can't show them.
    pub fn sink(&self, card: bool) -> AppSink {
        let (first, next, events) = (self.clone(), self.clone(), self.clone());
        let sink = AppSink::builder()
            .caps(&picture::caps(card))
            .sync(true)
            .qos(true)
            .max_lateness(LATENESS_NANOS)
            .max_buffers(1)
            .enable_last_sample(false)
            .wait_on_eos(false)
            .callbacks(
                AppSinkCallbacks::builder()
                    .new_preroll(move |sink| {
                        first.take(&sink.pull_preroll().map_err(|_| gst::FlowError::Eos)?)
                    })
                    .new_sample(move |sink| {
                        next.take(&sink.pull_sample().map_err(|_| gst::FlowError::Eos)?)
                    })
                    .propose_allocation(|_, query| {
                        query.add_allocation_meta::<VideoMeta>(None);
                        cuda::offer_pool(query);
                        true
                    })
                    .build(),
            )
            .build();
        let told = sink.downgrade();
        let video = Video::new(move || {
            if let Some(sink) = told.upgrade() {
                let refused = gst::Structure::new_empty(REFUSED);
                let message = gst::message::Application::builder(refused).src(&sink);
                let _ = sink.post_message(message.build());
            }
        });
        *self.screen() = Screen {
            video: Some(video),
            ..Screen::default()
        };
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

pub use cuda::prepare;

/// Whether the graphics card can't show the frames where the decoder leaves them.
pub fn refused(message: &gst::message::Application) -> bool {
    message
        .structure()
        .is_some_and(|said| said.name() == REFUSED)
}
