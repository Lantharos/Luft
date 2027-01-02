use std::time::{SystemTime, UNIX_EPOCH};

use adler::{App, Saved, State, command};

use super::{Players, Plays};

/// How many videos are remembered.
const REMEMBERED: usize = 300;
/// Someone who left this soon didn't start, and someone who left this late was done. In seconds.
const STARTED: f64 = 10.0;
const DONE: f64 = 15.0;

/// Where someone left a video. Times are in seconds.
#[adler::data]
#[derive(Clone)]
pub struct Position {
    pub path: String,
    pub size: u64,
    pub at: f64,
    pub length: f64,
    /// When it was watched last, since 1970.
    pub seen: f64,
}

/// Where videos were left, the last one first.
pub static POSITIONS: Saved<Vec<Position>> = Saved::new("positions");

#[command]
pub fn remember_position(app: App, path: String, size: u64, at: f64, length: f64) {
    let seen = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    app.change(&POSITIONS, |positions| {
        positions.retain(|known| known.path != path);
        if at >= STARTED && at <= length - DONE {
            positions.insert(
                0,
                Position {
                    path,
                    size,
                    at,
                    length,
                    seen: seen.as_secs_f64(),
                },
            );
            positions.truncate(REMEMBERED);
        }
    });
}

/// How loud Magpie is.
#[adler::data]
#[derive(Clone, Copy)]
#[serde(default)]
pub struct Volume {
    /// From 0 to 1.
    pub level: f64,
    pub muted: bool,
}

impl Default for Volume {
    fn default() -> Self {
        Self {
            level: 1.0,
            muted: false,
        }
    }
}

pub static VOLUME: Saved<Volume> = Saved::new("volume");

#[command]
pub fn change_volume(app: App, players: State<Players>, volume: Volume) {
    for which in [Plays::Film, Plays::Song] {
        players.with(which, |player| player.volume(volume.level, volume.muted));
    }
    app.change(&VOLUME, |kept| *kept = volume);
}
