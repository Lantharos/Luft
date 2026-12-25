use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use luft_app::Events;
use parking_lot::Mutex;
use serde::Serialize;
use specta::Type;

use super::{Cue, cues};
use crate::app::events::SUBTITLES;

const PASS_ON_EVERY: Duration = Duration::from_millis(100);

#[derive(Clone, Serialize, Type)]
pub struct SubtitlesFound {
    request: u32,
    cues: Vec<Cue>,
    done: bool,
}

/// Reads subtitles from inside videos, and passes cues on while the rest of a
/// long film is still being read.
#[derive(Clone)]
pub struct SubtitleReader {
    events: Events,
    wanted: Arc<Mutex<HashSet<u32>>>,
}

impl SubtitleReader {
    pub fn new(events: Events) -> Self {
        Self {
            events,
            wanted: Arc::default(),
        }
    }

    pub fn read(&self, request: u32, path: PathBuf, id: String, position: f64) {
        self.wanted.lock().insert(request);
        let reader = self.clone();
        std::thread::spawn(move || {
            let pass_on = |cues| reader.pass_on(request, cues, false);
            let wanted = || reader.wanted.lock().contains(&request);
            let mut found = Found::new(&pass_on, &wanted);
            if let Err(error) = cues(&path, &id, position, &mut found) {
                eprintln!("magpie: can't read subtitles: {error}");
            }
            reader.pass_on(request, found.rest(), true);
            reader.stop(request);
        });
    }

    fn pass_on(&self, request: u32, cues: Vec<Cue>, done: bool) {
        self.events.emit(
            SUBTITLES,
            SubtitlesFound {
                request,
                cues,
                done,
            },
        );
    }

    pub fn stop(&self, request: u32) {
        self.wanted.lock().remove(&request);
    }
}

pub struct Found<'a> {
    cues: Vec<Cue>,
    passed_on: Option<Instant>,
    pass_on: &'a dyn Fn(Vec<Cue>),
    wanted: &'a dyn Fn() -> bool,
}

impl<'a> Found<'a> {
    pub fn new(pass_on: &'a dyn Fn(Vec<Cue>), wanted: &'a dyn Fn() -> bool) -> Self {
        Self {
            cues: Vec::new(),
            passed_on: None,
            pass_on,
            wanted,
        }
    }

    pub fn push(&mut self, cue: Cue) {
        self.cues.push(cue);
    }

    pub fn rest(self) -> Vec<Cue> {
        self.cues
    }

    /// Whether to go on reading. Asked between the parts of a file, so what was
    /// found so far is passed on here too.
    pub fn wanted(&mut self) -> bool {
        let due = self
            .passed_on
            .is_none_or(|passed_on| passed_on.elapsed() >= PASS_ON_EVERY);
        if due && !self.cues.is_empty() {
            self.passed_on = Some(Instant::now());
            (self.pass_on)(std::mem::take(&mut self.cues));
        }
        (self.wanted)()
    }
}
