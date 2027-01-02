use std::path::Path;
use std::time::Duration;

use super::super::Told;
use super::super::subtitles::{self, Cue, Cues};
use super::{Playing, Task};

#[derive(Default, PartialEq)]
enum From {
    #[default]
    Nowhere,
    Inside,
    File,
}

/// What is said in a video, and who hears of it.
#[derive(Default)]
pub struct Captions {
    from: From,
    /// What came with the video so far.
    inside: Cues,
    file: Cues,
    shown: Option<String>,
    reading: Option<Task>,
    next: Option<Task>,
}

impl Captions {
    fn at(&self, now: u64) -> (Option<String>, Option<u64>) {
        match self.from {
            From::Nowhere => (None, None),
            From::Inside => self.inside.at(now),
            From::File => self.file.at(now),
        }
    }
}

impl Playing {
    pub(super) fn said(&self, cue: Cue) {
        let shown = {
            let mut captions = self.captions.borrow_mut();
            captions.inside.add(cue);
            captions.from == From::Inside
        };
        if shown {
            self.caption();
        }
    }

    pub(super) fn forget_captions(&self) {
        *self.captions.borrow_mut() = Captions {
            shown: self.captions.borrow_mut().shown.take(),
            ..Captions::default()
        };
        self.caption();
    }

    pub(super) fn pick_captions(&self, track: Option<&str>) {
        let pipeline = self.pipeline();
        let others = track.is_some_and(|track| {
            self.streams
                .borrow_mut()
                .as_mut()
                .is_some_and(|streams| streams.pick(track, &pipeline))
        });
        {
            let mut captions = self.captions.borrow_mut();
            captions.reading = None;
            captions.from = track.map_or(From::Nowhere, |_| From::Inside);
            if others {
                captions.inside.clear();
            }
        }
        self.caption();
        if others {
            self.seek(self.position());
        }
    }

    pub(super) fn read_captions(&self, path: &Path) {
        let path = path.to_owned();
        let playing = self.me.clone();
        let reading = Task::new(async move {
            let name = path.display().to_string();
            let cues = match adler::blocking(move || subtitles::read(&path)).await {
                Ok(cues) => cues,
                Err(error) => {
                    eprintln!("playback: {name}: {error}");
                    return;
                }
            };
            let Some(playing) = playing.upgrade() else {
                return;
            };
            {
                let mut captions = playing.captions.borrow_mut();
                captions.file.clear();
                cues.into_iter().for_each(|cue| captions.file.add(cue));
                captions.from = From::File;
            }
            playing.caption();
        });
        self.captions.borrow_mut().reading = Some(reading);
    }

    /// Says what is on screen now, and comes back when that changes.
    pub(super) fn caption(&self) {
        let now = self.position();
        let changed = {
            let mut captions = self.captions.borrow_mut();
            let (text, next) = captions.at(now);
            captions.next = next.filter(|_| self.moving()).map(|next| {
                let wait = Duration::from_millis(next - now).div_f64(self.rate.get());
                let playing = self.me.clone();
                Task::new(async move {
                    tokio::time::sleep(wait).await;
                    if let Some(playing) = playing.upgrade() {
                        playing.caption();
                    }
                })
            });
            (captions.shown != text).then(|| {
                captions.shown.clone_from(&text);
                text
            })
        };
        if let Some(text) = changed {
            self.tell(Told::Subtitle(text));
        }
    }
}
