use std::io::{ErrorKind, Read, Result};
use std::process::{Child, ChildStdout, Stdio};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread;

use super::{cache, decode, known};
use crate::Sender;

const CLIP: &str = "schelf.clip";

#[derive(Default)]
struct Playback {
    stopped: bool,
    decoder: Option<Child>,
}

type Shared = Arc<Mutex<Playback>>;

fn state(playback: &Shared) -> MutexGuard<'_, Playback> {
    playback.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Plays one of the store's videos at a time, over and over. What decodes them
/// is a process with nothing in reach, as anyone can put a video in the store.
pub struct Clips {
    out: Sender,
    playing: Option<Shared>,
}

impl Clips {
    pub fn new(out: Sender) -> Self {
        Self { out, playing: None }
    }

    /// Plays a video instead of the one that's on, or none.
    pub fn play(&mut self, url: Option<String>) {
        if let Some(playback) = self.playing.take() {
            let mut state = state(&playback);
            state.stopped = true;
            if let Some(decoder) = &mut state.decoder {
                let _ = decoder.kill();
            }
        }
        if let Some(url) = url.filter(|url| known(url)) {
            let playback = Shared::default();
            self.playing = Some(playback.clone());
            let out = self.out.clone();
            thread::spawn(move || {
                if let Some(frames) = open(&playback, &url) {
                    show(&playback, frames, &out, &url);
                }
                if let Some(mut decoder) = state(&playback).decoder.take() {
                    let _ = decoder.kill();
                    let _ = decoder.wait();
                }
            });
        }
    }
}

fn open(playback: &Shared, url: &str) -> Option<ChildStdout> {
    let file = cache(url)?;
    let program = std::env::current_exe().ok()?;
    let mut state = state(playback);
    if state.stopped {
        return None;
    }
    let mut decoder = luft_app::thumbnails::confined(&file, program.to_str()?)
        .ok()?
        .arg(decode::MODE)
        .arg(&file)
        .stdout(Stdio::piped())
        .spawn()
        .inspect_err(|error| eprintln!("Could not play {url}: {error}"))
        .ok()?;
    let frames = decoder.stdout.take();
    state.decoder = Some(decoder);
    frames
}

/// Says which video it is once there's a frame of it to show.
fn show(playback: &Shared, mut frames: ChildStdout, out: &Sender, url: &str) {
    let mut started = false;
    while let Ok(frame) = next(&mut frames) {
        let state = state(playback);
        if state.stopped {
            return;
        }
        out.frame(CLIP, Some(frame));
        if !started {
            out.send(CLIP, url);
            started = true;
        }
    }
}

fn next(frames: &mut ChildStdout) -> Result<adler::shell::Image> {
    let mut size = [[0; 4]; 2];
    frames.read_exact(size.as_flattened_mut())?;
    let [width, height] = size.map(u32::from_ne_bytes);
    let fits = |length: u32, most: i32| (1..=most.unsigned_abs()).contains(&length);
    if !fits(width, decode::WIDEST) || !fits(height, decode::TALLEST) {
        return Err(ErrorKind::InvalidData.into());
    }
    let mut pixels: Arc<[u8]> = std::iter::repeat_n(0, (width * height * 4) as usize).collect();
    frames.read_exact(Arc::get_mut(&mut pixels).expect("nobody else has it yet"))?;
    Ok(adler::shell::Image::from_premultiplied_arc(
        width, height, pixels,
    ))
}
