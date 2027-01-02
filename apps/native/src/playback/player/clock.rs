use std::time::{Duration, Instant};

use gstreamer::prelude::*;
use tokio::time::MissedTickBehavior;

use super::super::Told;
use super::super::sound::Spectrum;
use super::{Playing, Task};

/// How often the interface hears where a file is.
const PACE: Duration = Duration::from_millis(250);
/// How often it hears what the music looks like.
const BEAT: Duration = Duration::from_micros(16_667);

impl Playing {
    /// Starts telling time while something moves, and stops when nothing does.
    pub(super) fn keep_time(&self) {
        let playing = self.me.clone();
        self.clock.set(self.moving().then(|| {
            Task::new(async move {
                loop {
                    tokio::time::sleep(PACE).await;
                    let Some(playing) = playing.upgrade() else {
                        break;
                    };
                    playing.state();
                }
            })
        }));
    }

    /// Tells how the music looks until it is silent or nobody looks.
    pub(super) fn keep_listening(&self) {
        if !self.listening.get() {
            self.bands.set(None);
            return;
        }
        let bands = self.bands.take();
        if bands.as_ref().is_some_and(|bands| !bands.finished()) || !self.moving() {
            self.bands.set(bands);
            return;
        }
        let playing = self.me.clone();
        self.bands.set(Some(Task::new(async move {
            let mut spectrum = Spectrum::new();
            let mut beat = tokio::time::interval(BEAT);
            beat.set_missed_tick_behavior(MissedTickBehavior::Skip);
            let mut last = Instant::now();
            loop {
                beat.tick().await;
                let Some(playing) = playing.upgrade() else {
                    break;
                };
                let passed = last.elapsed().as_secs_f32();
                last = Instant::now();
                let now = playing
                    .pipeline()
                    .current_running_time()
                    .filter(|_| playing.moving());
                let (bands, energy, visible) =
                    spectrum.advance(passed, |samples| playing.tap.read(now?, samples));
                playing.tell(Told::Bands { bands, energy });
                if !visible && !playing.moving() {
                    break;
                }
            }
        })));
    }
}
