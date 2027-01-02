use gstreamer as gst;
use gstreamer::{MessageView, State, prelude::*};

use super::super::streams::Streams;
use super::super::{Told, codecs};
use super::Playing;
use super::pipeline::{Switch, cue};

impl Playing {
    pub(super) fn hear(&self, message: &gst::Message) {
        match message.view() {
            MessageView::AsyncDone(_) => self.arrive(),
            MessageView::Eos(_) => self.end(),
            MessageView::Error(error) => self.recover(error),
            MessageView::StreamStart(_) => self.switch(),
            MessageView::StreamCollection(found) => {
                *self.streams.borrow_mut() = Some(Streams::new(found.stream_collection()));
            }
            MessageView::Application(said) => {
                if let Some(cue) = cue(said) {
                    self.said(cue);
                }
            }
            MessageView::Element(said) => {
                if let Some(missing) = codecs::missing(said) {
                    self.missing.borrow_mut().push(missing);
                }
            }
            MessageView::DurationChanged(_) => self.state(),
            MessageView::ClockLost(_) if self.moving() => {
                let pipeline = self.pipeline();
                let _ = pipeline.set_state(State::Paused);
                let _ = pipeline.set_state(State::Playing);
            }
            _ => {}
        }
    }

    /// The pipeline got to where it was sent.
    fn arrive(&self) {
        self.going.set(None);
        if let Some(then) = self.then.take()
            && self.jump(then)
        {
            return;
        }
        if self.ready.replace(true) {
            self.caption();
            self.state();
            return;
        }
        let blind =
            self.frames.is_some() && self.missing.borrow().iter().any(|missing| missing.picture);
        if blind {
            self.missing.borrow_mut().retain(|missing| missing.picture);
            self.fail();
            return;
        }
        if let Some(frames) = &self.frames {
            frames.show();
        }
        if !self.opened.replace(true) {
            self.open();
        }
        self.move_on();
    }

    fn open(&self) {
        let mut seeking = gst::query::Seeking::new(gst::Format::Time);
        let seekable = self.pipeline().query(&mut seeking) && seeking.result().0;
        let subtitles = self
            .streams
            .borrow()
            .as_ref()
            .map(Streams::tracks)
            .unwrap_or_default();
        self.tell(Told::Opened {
            duration: self.duration(),
            size: self.frames.as_ref().and_then(|frames| frames.size()),
            subtitles,
            seekable,
        });
    }

    fn end(&self) {
        if self.going.get().is_some() || self.then.get().is_some() {
            return;
        }
        self.ended.set(true);
        self.move_on();
        self.tell(Told::Ended);
    }

    fn switch(&self) {
        match self.queue.switch() {
            None => {}
            Some(Switch::To(uri)) => {
                *self.uri.borrow_mut() = uri;
                self.forget_captions();
                self.tell(Told::Next);
                if self.rate.get() != 1.0 {
                    self.seek(0);
                }
                self.state();
            }
            Some(Switch::Away) => {
                self.astray.set(true);
                self.end();
            }
        }
    }

    /// Goes on without the graphics card when that was the trouble.
    fn recover(&self, error: &gst::message::Error) {
        eprintln!(
            "playback: {}: {} ({})",
            error
                .src()
                .map(|source| source.path_string())
                .unwrap_or_default(),
            error.error(),
            error.debug().unwrap_or_default()
        );
        let blank = self.frames.as_ref().is_some_and(|frames| !frames.came());
        let trouble =
            codecs::give_up(error.src()) || (blank && codecs::give_up_within(&self.pipeline()));
        if !trouble || self.start(self.position()).is_err() {
            self.fail();
        }
    }
}
