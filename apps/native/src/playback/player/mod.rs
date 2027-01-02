mod captions;
mod clock;
mod messages;
mod pipeline;

use std::cell::{Cell, RefCell};
use std::path::Path;
use std::rc::{Rc, Weak};

use adler::App;
use futures_util::StreamExt;
use gstreamer as gst;
use gstreamer::{ClockTime, SeekFlags, SeekType, State, prelude::*};
use tokio::task::JoinHandle;

use captions::Captions;
use pipeline::{Parts, Queue};

use super::codecs::Missing;
use super::frames::Frames;
use super::sound::Tap;
use super::streams::Streams;
use super::{Opening, Told};

/// Something that goes on beside the app, until it is dropped.
struct Task(JoinHandle<()>);

impl Task {
    fn new(work: impl Future<Output = ()> + 'static) -> Self {
        Self(adler::spawn(work))
    }

    fn finished(&self) -> bool {
        self.0.is_finished()
    }
}

impl Drop for Task {
    fn drop(&mut self) {
        self.0.abort();
    }
}

struct Playing {
    me: Weak<Self>,
    tell: Box<dyn Fn(Told)>,
    uri: RefCell<String>,
    pipeline: RefCell<gst::Element>,
    bus: Cell<Option<Task>>,
    /// Counts the pipelines, as one that is done still has things to say.
    turn: Cell<u32>,
    frames: Option<Frames>,
    /// Whether frames may stay on the graphics card.
    card: Cell<bool>,
    tap: Tap,
    queue: Queue,
    missing: RefCell<Vec<Missing>>,
    streams: RefCell<Option<Streams>>,
    captions: RefCell<Captions>,

    wanted: Cell<bool>,
    ended: Cell<bool>,
    volume: Cell<(f64, bool)>,
    rate: Cell<f64>,
    /// Whether the pipeline got to where it starts.
    ready: Cell<bool>,
    opened: Cell<bool>,
    /// Whether the pipeline went on to something nobody wants.
    astray: Cell<bool>,
    /// Where it is going, and where to go after that.
    going: Cell<Option<u64>>,
    then: Cell<Option<u64>>,
    /// Whether places come quicker than it gets to them, as when a timeline is dragged.
    hurried: Cell<bool>,
    /// Where it only got close to.
    rough: Cell<Option<u64>>,
    last: Cell<u64>,

    clock: Cell<Option<Task>>,
    listening: Cell<bool>,
    bands: Cell<Option<Task>>,
}

impl Playing {
    fn tell(&self, told: Told) {
        (self.tell)(told);
    }

    fn pipeline(&self) -> gst::Element {
        self.pipeline.borrow().clone()
    }

    fn moving(&self) -> bool {
        self.wanted.get() && self.ready.get() && !self.ended.get()
    }

    fn duration(&self) -> Option<u64> {
        self.pipeline()
            .query_duration::<ClockTime>()
            .map(ClockTime::mseconds)
    }

    fn position(&self) -> u64 {
        let position = self
            .then
            .get()
            .or(self.going.get())
            .or_else(|| self.ended.get().then(|| self.duration()).flatten())
            .or_else(|| {
                self.pipeline()
                    .query_position::<ClockTime>()
                    .map(ClockTime::mseconds)
            })
            .unwrap_or_else(|| self.last.get());
        self.last.set(position);
        position
    }

    fn state(&self) {
        if self.opened.get() {
            self.tell(Told::State {
                position: self.position(),
                duration: self.duration(),
                playing: self.wanted.get() && !self.ended.get(),
            });
        }
    }

    /// Starts from a fresh pipeline, at a moment of the file.
    fn start(&self, at: u64) -> adler::Result {
        let old = self.pipeline();
        let _ = old.set_state(State::Null);
        self.queue.take_back();
        let (volume, muted) = self.volume.get();
        let pipeline = pipeline::build(Parts {
            uri: &self.uri.borrow(),
            frames: self.frames.as_ref(),
            card: self.card.get(),
            tap: &self.tap,
            queue: &self.queue,
            volume,
            muted,
        })?;
        self.ready.set(false);
        self.last.set(at);
        self.astray.set(false);
        self.going.set(None);
        self.rough.set(None);
        self.hurried.set(false);
        self.then
            .set((at > 0 || self.rate.get() != 1.0).then_some(at));
        self.follow(&pipeline);
        *self.pipeline.borrow_mut() = pipeline.clone();
        pipeline.set_state(State::Paused)?;
        Ok(())
    }

    fn next_turn(&self) -> u32 {
        self.turn.update(|turn| turn.wrapping_add(1));
        self.turn.get()
    }

    fn follow(&self, pipeline: &gst::Element) {
        let mut messages = pipeline.bus().expect("pipelines have a bus").stream();
        let playing = self.me.clone();
        let turn = self.next_turn();
        self.bus.set(Some(Task::new(async move {
            while let Some(message) = messages.next().await
                && let Some(playing) = playing.upgrade()
                && playing.turn.get() == turn
            {
                playing.hear(&message);
            }
        })));
    }

    fn play(&self, playing: bool) {
        self.wanted.set(playing);
        if playing && self.ended.replace(false) {
            if self.astray.get() {
                if let Err(error) = self.start(0) {
                    eprintln!("playback: {error}");
                    self.fail();
                }
                return;
            }
            self.seek(0);
        }
        self.move_on();
    }

    /// Has the pipeline do what is wanted of it.
    fn move_on(&self) {
        if self.ready.get() {
            let state = if self.moving() {
                State::Playing
            } else {
                State::Paused
            };
            let _ = self.pipeline().set_state(state);
        }
        self.keep_time();
        self.keep_listening();
        self.caption();
        self.state();
    }

    /// Goes somewhere, after it got to where it is going already.
    fn seek(&self, millis: u64) {
        self.ended.set(false);
        if !self.ready.get() || self.going.get().is_some() {
            let overtaken = self.then.replace(Some(millis)).is_some();
            self.hurried.set(overtaken && self.ready.get());
        } else {
            self.jump(millis, SeekFlags::ACCURATE);
        }
    }

    /// Says whether the file lets it.
    fn jump(&self, millis: u64, how: SeekFlags) -> bool {
        let jumped = self
            .pipeline()
            .seek(
                self.rate.get(),
                SeekFlags::FLUSH | how,
                SeekType::Set,
                ClockTime::from_mseconds(millis),
                SeekType::None,
                ClockTime::NONE,
            )
            .is_ok();
        self.going.set(jumped.then_some(millis));
        jumped
    }

    fn fail(&self) {
        self.next_turn();
        let _ = self.pipeline().set_state(State::Null);
        self.ready.set(false);
        self.wanted.set(false);
        self.keep_time();
        self.keep_listening();
        let mut codecs: Vec<String> = Vec::new();
        for missing in self.missing.borrow().iter() {
            if !codecs.contains(&missing.name) {
                codecs.push(missing.name.clone());
            }
        }
        self.tell(Told::Failed { codecs });
    }
}

/// Plays a video or a song. Dropping it stops it and clears its frame.
pub struct Player(Rc<Playing>);

impl Player {
    pub fn open(
        app: &App,
        frame: &'static str,
        uri: &str,
        opening: Opening,
        tell: impl Fn(Told) + 'static,
    ) -> adler::Result<Self> {
        gst::init()?;
        let player = Self(Rc::new_cyclic(|me| Playing {
            me: me.clone(),
            tell: Box::new(tell),
            uri: RefCell::new(uri.to_owned()),
            pipeline: RefCell::new(gst::Pipeline::new().upcast()),
            bus: Cell::default(),
            turn: Cell::default(),
            frames: opening.video.then(|| Frames::new(app.clone(), frame)),
            card: Cell::new(true),
            tap: Tap::default(),
            queue: Queue::default(),
            missing: RefCell::default(),
            streams: RefCell::default(),
            captions: RefCell::default(),
            wanted: Cell::new(opening.playing),
            ended: Cell::default(),
            volume: Cell::new((opening.volume, opening.muted)),
            rate: Cell::new(opening.rate),
            ready: Cell::default(),
            opened: Cell::default(),
            astray: Cell::default(),
            going: Cell::default(),
            then: Cell::default(),
            hurried: Cell::default(),
            rough: Cell::default(),
            last: Cell::default(),
            clock: Cell::default(),
            listening: Cell::default(),
            bands: Cell::default(),
        }));
        player.0.start(opening.at.unwrap_or_default())?;
        Ok(player)
    }

    pub fn play(&self, playing: bool) {
        self.0.play(playing);
    }

    pub fn seek(&self, millis: u64) {
        self.0.seek(millis);
        self.0.state();
    }

    /// Sets how loud it is, from 0 to 1.
    pub fn volume(&self, level: f64, muted: bool) {
        self.0.volume.set((level, muted));
        let pipeline = self.0.pipeline();
        pipeline.set_property("volume", level);
        pipeline.set_property("mute", muted);
    }

    /// Plays faster or slower, at the same pitch.
    pub fn rate(&self, rate: f64) {
        if self.0.rate.replace(rate) != rate && !self.0.ended.get() {
            self.0.seek(self.0.position());
        }
    }

    /// Shows one of the tracks it opened with, or none.
    pub fn subtitles(&self, track: Option<&str>) {
        self.0.pick_captions(track);
    }

    /// Shows the subtitles of an `.srt` or `.vtt` file.
    pub fn subtitle_file(&self, path: &Path) {
        self.0.read_captions(path);
    }

    /// Whether [`Told::Bands`] comes.
    pub fn listen(&self, on: bool) {
        self.0.listening.set(on);
        self.0.keep_listening();
    }

    /// What plays after this without a gap, or nothing.
    pub fn queue(&self, uri: Option<&str>) {
        self.0.queue.set(uri, &self.0.pipeline());
    }
}

impl Drop for Player {
    fn drop(&mut self) {
        self.0.bus.set(None);
        let _ = self.0.pipeline().set_state(State::Null);
        if let Some(frames) = &self.0.frames {
            frames.clear();
        }
    }
}
