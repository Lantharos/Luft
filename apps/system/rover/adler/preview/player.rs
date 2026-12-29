use std::cell::{Cell, RefCell};
use std::rc::Rc;
use std::time::Duration;

use gio::glib;
use gstreamer::{self as gst, ClockTime, MessageView, State, prelude::*};
use gstreamer_app::{AppSink, AppSinkCallbacks};
use gstreamer_video::{VideoFrameRef, VideoInfo, prelude::*};

use super::{FRAME, Request, Sender};

fn image(sample: gst::Sample) -> Result<adler::Image, gst::FlowError> {
    let error = gst::FlowError::Error;
    let info = VideoInfo::from_caps(sample.caps().ok_or(error)?).map_err(|_| error)?;
    let view = VideoFrameRef::from_buffer_ref_readable(sample.buffer().ok_or(error)?, &info)
        .map_err(|_| error)?;
    let row = view.width() as usize * 4;
    let stride = usize::try_from(view.plane_stride()[0]).map_err(|_| error)?;
    let data = view.plane_data(0).map_err(|_| error)?;
    let len = row * view.height() as usize;
    let pixels = if stride == row {
        std::sync::Arc::from(&data[..len])
    } else {
        let mut packed = Vec::with_capacity(len);
        for line in data.chunks(stride).take(view.height() as usize) {
            packed.extend_from_slice(&line[..row]);
        }
        packed.into()
    };
    Ok(adler::Image::from_premultiplied_arc(
        view.width(),
        view.height(),
        pixels,
    ))
}

fn frame(sample: gst::Sample, out: &Sender) -> Result<gst::FlowSuccess, gst::FlowError> {
    out.frame(FRAME, Some(image(sample)?));
    Ok(gst::FlowSuccess::Ok)
}

fn caps(width: i32, height: i32) -> gst::Caps {
    gst::Caps::builder("video/x-raw")
        .field("format", "RGBA")
        .field("pixel-aspect-ratio", gst::Fraction::new(1, 1))
        .field("width", gst::IntRange::<i32>::new(1, width))
        .field("height", gst::IntRange::<i32>::new(1, height))
        .build()
}

#[derive(Default)]
pub(super) struct Media {
    pub image: Option<adler::Image>,
    pub duration: Option<u64>,
    pub dimensions: Option<(i32, i32)>,
}

pub(super) fn probe(uri: &str, video: bool) -> Option<Media> {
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

fn sink(out: Sender) -> AppSink {
    let first = out.clone();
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
                    frame(sink.pull_sample().map_err(|_| gst::FlowError::Eos)?, &out)
                })
                .build(),
        )
        .build()
}

struct Playback {
    id: u32,
    out: Sender,
    pipeline: gst::Element,
    ended: Cell<bool>,
    clock: RefCell<Option<glib::JoinHandle<()>>>,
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
        self.out.send(
            "preview.playback",
            &(
                self.id,
                position,
                duration,
                self.clock.borrow().is_some(),
                self.pipeline.property::<bool>("mute"),
            ),
        );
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
            self.clock
                .replace(Some(glib::spawn_future_local(async move {
                    loop {
                        glib::timeout_future(Duration::from_millis(250)).await;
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
        self.out.send("preview.error", &self.id);
    }
}

pub(super) struct Player {
    state: Rc<Playback>,
    _watch: gst::bus::BusWatchGuard,
}

impl Player {
    pub(super) fn open(uri: &str, video: bool, id: u32, out: Sender) -> Result<Self, adler::Error> {
        gst::init()?;
        let pipeline = gst::ElementFactory::make("playbin3")
            .property("uri", uri)
            .build()?;
        if video {
            pipeline.set_property("video-sink", sink(out.clone()));
        } else {
            pipeline.set_property_from_str("flags", "audio+soft-volume");
        }
        let bus = pipeline.bus().expect("playbin bus");
        let state = Rc::new(Playback {
            id,
            out,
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

    pub(super) fn control(&self, request: Request) {
        let stream = &self.state;
        match request {
            Request::Play { playing } => {
                if playing && stream.ended.get() {
                    stream.seek(0);
                }
                if stream
                    .pipeline
                    .set_state(if playing {
                        State::Playing
                    } else {
                        State::Paused
                    })
                    .is_err()
                {
                    stream.failure();
                }
            }
            Request::Mute { muted } => {
                stream.pipeline.set_property("mute", muted);
                stream.position();
            }
            Request::Seek { millis } => stream.seek(millis),
            _ => unreachable!(),
        }
    }
}

impl Drop for Player {
    fn drop(&mut self) {
        self.state.stop_clock();
        let _ = self.state.pipeline.set_state(State::Null);
        self.state.out.frame(FRAME, None);
    }
}
