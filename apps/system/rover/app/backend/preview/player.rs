use std::cell::{Cell, RefCell};
use std::rc::Rc;
use std::time::Duration;

use adler::{App, Channel, Image};
use gio::glib;
use gstreamer::{self as gst, ClockTime, MessageView, State, prelude::*};
use gstreamer_app::{AppSink, AppSinkCallbacks};

use tokio::task::JoinHandle;

use super::{FRAME, Shown};
use crate::video::{caps, image};

/// How often the interface hears where a recording is.
const PACE: Duration = Duration::from_millis(250);

fn frame(sample: gst::Sample, app: &App) -> Result<gst::FlowSuccess, gst::FlowError> {
    app.frame(FRAME, Some(image(sample)?));
    Ok(gst::FlowSuccess::Ok)
}

#[derive(Default)]
pub struct Media {
    pub image: Option<Image>,
    pub duration: Option<u64>,
    pub dimensions: Option<(i32, i32)>,
}

pub fn probe(uri: &str, video: bool) -> Option<Media> {
    gst::init().ok()?;
    let pipeline = gst::ElementFactory::make("playbin3")
        .property("uri", uri)
        .build()
        .ok()?;
    let sink = if video {
        let sink = AppSink::builder().caps(&caps(360, 290)).build();
        pipeline.set_property_from_str("flags", "video");
        pipeline.set_property("video-sink", &sink);
        Some(sink)
    } else {
        let sink = gst::ElementFactory::make("fakesink").build().ok()?;
        pipeline.set_property_from_str("flags", "audio");
        pipeline.set_property("audio-sink", &sink);
        None
    };
    let media = pipeline.set_state(State::Paused).ok().and_then(|_| {
        let (_, current, _) = pipeline.state(ClockTime::from_seconds(3));
        if current != State::Paused {
            return None;
        }
        let image = sink
            .and_then(|s| s.try_pull_preroll(ClockTime::ZERO))
            .and_then(|s| image(s).ok());
        let duration = pipeline.query_duration::<ClockTime>().map(|d| d.mseconds());
        let dimensions = pipeline
            .bus()?
            .iter_filtered(&[gst::MessageType::StreamsSelected])
            .find_map(|message| {
                let MessageView::StreamsSelected(selection) = message.view() else {
                    return None;
                };
                selection.streams().find_map(|stream| {
                    let caps = stream.caps()?;
                    let info = caps.structure(0)?;
                    Some((
                        info.get::<i32>("width").ok()?,
                        info.get::<i32>("height").ok()?,
                    ))
                })
            });
        Some(Media {
            image,
            duration,
            dimensions,
        })
    });
    let _ = pipeline.set_state(State::Null);
    media
}

fn sink(app: App) -> AppSink {
    let first = app.clone();
    AppSink::builder()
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
                    frame(
                        sink.pull_preroll().map_err(|_| gst::FlowError::Eos)?,
                        &first,
                    )
                })
                .new_sample(move |sink| {
                    frame(sink.pull_sample().map_err(|_| gst::FlowError::Eos)?, &app)
                })
                .build(),
        )
        .build()
}

struct Playback {
    app: App,
    told: Channel<Shown>,
    pipeline: gst::Element,
    ended: Cell<bool>,
    clock: RefCell<Option<JoinHandle<()>>>,
}
impl Playback {
    fn position(&self) {
        let duration = self
            .pipeline
            .query_duration::<ClockTime>()
            .map_or(0, |t| t.mseconds());
        let position = if self.ended.get() {
            duration
        } else {
            self.pipeline
                .query_position::<ClockTime>()
                .map_or(0, |t| t.mseconds())
        };
        self.told.send(Shown::Playback {
            position,
            duration,
            playing: self.clock.borrow().is_some(),
            muted: self.pipeline.property("mute"),
        });
    }
    fn stop_clock(&self) {
        if let Some(timer) = self.clock.take() {
            timer.abort();
        }
    }
    fn running(self: &Rc<Self>, playing: bool) {
        self.stop_clock();
        if playing {
            let state = self.clone();
            self.clock.replace(Some(adler::spawn(async move {
                loop {
                    tokio::time::sleep(PACE).await;
                    state.position();
                }
            })));
        }
        self.position();
    }
    fn seek(&self, millis: u64) {
        if self
            .pipeline
            .seek_simple(
                gst::SeekFlags::FLUSH | gst::SeekFlags::ACCURATE,
                ClockTime::from_mseconds(millis),
            )
            .is_ok()
        {
            self.ended.set(false);
        }
    }
    fn failure(&self) {
        self.stop_clock();
        let _ = self.pipeline.set_state(State::Null);
        self.told.send(Shown::Failed);
    }
}

pub struct Player {
    state: Rc<Playback>,
    _watch: gst::bus::BusWatchGuard,
}

impl Player {
    pub fn open(uri: &str, video: bool, app: App, told: Channel<Shown>) -> adler::Result<Self> {
        gst::init()?;
        let pipeline = gst::ElementFactory::make("playbin3")
            .property("uri", uri)
            .build()?;
        if video {
            pipeline.set_property("video-sink", sink(app.clone()));
        } else {
            pipeline.set_property_from_str("flags", "audio+soft-volume");
        }
        let bus = pipeline.bus().expect("playbin bus");
        let state = Rc::new(Playback {
            app,
            told,
            pipeline,
            ended: Cell::default(),
            clock: RefCell::default(),
        });
        let stream = state.clone();
        let watch = bus.add_watch_local(move |_, message| {
            match message.view() {
                MessageView::Eos(_) => {
                    stream.ended.set(true);
                    let _ = stream.pipeline.set_state(State::Paused);
                    stream.running(false);
                }
                MessageView::Error(error) => {
                    eprintln!("rover: {}", error.error());
                    stream.failure();
                }
                MessageView::StateChanged(change)
                    if message.src() == Some(stream.pipeline.upcast_ref()) =>
                {
                    if matches!(change.current(), State::Playing | State::Paused) {
                        stream.running(change.current() == State::Playing);
                    }
                }
                MessageView::AsyncDone(_) | MessageView::DurationChanged(_) => stream.position(),
                _ => {}
            }
            glib::ControlFlow::Continue
        })?;
        let player = Self {
            state,
            _watch: watch,
        };
        player.state.pipeline.set_state(State::Playing)?;
        Ok(player)
    }

    pub fn play(&self, playing: bool) {
        let stream = &self.state;
        if playing && stream.ended.get() {
            stream.seek(0);
        }
        let state = if playing {
            State::Playing
        } else {
            State::Paused
        };
        if stream.pipeline.set_state(state).is_err() {
            stream.failure();
        }
    }

    pub fn mute(&self, muted: bool) {
        self.state.pipeline.set_property("mute", muted);
        self.state.position();
    }

    pub fn seek(&self, millis: u64) {
        self.state.seek(millis);
    }
}

impl Drop for Player {
    fn drop(&mut self) {
        self.state.stop_clock();
        let _ = self.state.pipeline.set_state(State::Null);
        self.state.app.frame(FRAME, None);
    }
}
