pub mod desktop;
pub mod films;
pub mod positions;

use std::cell::RefCell;
use std::path::PathBuf;

use adler::{App, Channel, State, Type, command};
use serde::{Deserialize, Serialize};

use crate::playback::{Opening, Player, Told, Track, peaks};

/// What an image with this source shows the video that's open with.
const FRAME: &str = "film";

/// The video and the song that are open. A song stays open behind everything else.
#[derive(Default)]
pub struct Players {
    film: RefCell<Option<Player>>,
    song: RefCell<Option<Player>>,
}

#[derive(Clone, Copy, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Plays {
    Film,
    Song,
}

impl Players {
    fn slot(&self, which: Plays) -> &RefCell<Option<Player>> {
        match which {
            Plays::Film => &self.film,
            Plays::Song => &self.song,
        }
    }

    fn with(&self, which: Plays, act: impl FnOnce(&Player)) {
        if let Some(player) = &*self.slot(which).borrow() {
            act(player);
        }
    }
}

/// How something starts to play. Times are in seconds.
#[derive(Deserialize, Type)]
pub struct Start {
    at: f64,
    playing: bool,
    volume: f64,
    muted: bool,
    rate: f64,
}

/// What's heard from a player. Times are in seconds.
#[derive(Serialize, Type)]
#[serde(tag = "what", rename_all = "camelCase")]
pub enum Heard {
    Opened {
        duration: Option<f64>,
        size: Option<(u32, u32)>,
        subtitles: Vec<Track>,
        seekable: bool,
    },
    State {
        position: f64,
        duration: Option<f64>,
        playing: bool,
    },
    Subtitle {
        text: Option<String>,
    },
    Bands {
        bands: Vec<u8>,
        energy: [f32; 3],
    },
    Next,
    Ended,
    Failed {
        codecs: Vec<String>,
    },
}

fn seconds(millis: u64) -> f64 {
    millis as f64 / 1000.0
}

fn millis(seconds: f64) -> u64 {
    (seconds.max(0.0) * 1000.0).round() as u64
}

impl From<Told> for Heard {
    fn from(told: Told) -> Self {
        match told {
            Told::Opened {
                duration,
                size,
                subtitles,
                seekable,
            } => Self::Opened {
                duration: duration.map(seconds),
                size,
                subtitles,
                seekable,
            },
            Told::State {
                position,
                duration,
                playing,
            } => Self::State {
                position: seconds(position),
                duration: duration.map(seconds),
                playing,
            },
            Told::Subtitle(text) => Self::Subtitle { text },
            Told::Bands { bands, energy } => Self::Bands {
                bands: bands.to_vec(),
                energy,
            },
            Told::Next => Self::Next,
            Told::Ended => Self::Ended,
            Told::Failed { codecs } => Self::Failed { codecs },
        }
    }
}

fn uri(path: &PathBuf) -> adler::Result<String> {
    Ok(gio::glib::filename_to_uri(path, None)?.into())
}

/// Opens a video or a song instead of the one before. A video shows in the image `frame:film`.
#[command]
pub fn open_player(
    app: App,
    players: State<Players>,
    which: Plays,
    path: PathBuf,
    start: Start,
    heard: Channel<Heard>,
) -> adler::Result {
    let slot = players.slot(which);
    slot.take();
    let opening = Opening {
        video: matches!(which, Plays::Film),
        at: (start.at > 0.0).then(|| millis(start.at)),
        playing: start.playing,
        muted: start.muted,
        volume: start.volume,
        rate: start.rate,
    };
    let player = Player::open(&app, FRAME, &uri(&path)?, opening, move |told| {
        heard.send(told.into());
    })?;
    slot.replace(Some(player));
    Ok(())
}

#[command]
pub fn close_player(players: State<Players>, which: Plays) {
    players.slot(which).take();
}

#[command]
pub fn play(players: State<Players>, which: Plays, playing: bool) {
    players.with(which, |player| player.play(playing));
}

#[command]
pub fn seek(players: State<Players>, which: Plays, to: f64) {
    players.with(which, |player| player.seek(millis(to)));
}

#[command]
pub fn play_at_rate(players: State<Players>, which: Plays, rate: f64) {
    players.with(which, |player| player.rate(rate));
}

/// Shows subtitles that the open video came with, or none.
#[command]
pub fn pick_subtitles(players: State<Players>, track: Option<String>) {
    players.with(Plays::Film, |player| player.subtitles(track.as_deref()));
}

/// Shows the subtitles of a file over the open video.
#[command]
pub fn read_subtitles(players: State<Players>, path: PathBuf) {
    players.with(Plays::Film, |player| player.subtitle_file(&path));
}

/// Whether the song tells how loud each pitch is as it plays.
#[command]
pub fn listen(players: State<Players>, on: bool) {
    players.with(Plays::Song, |player| player.listen(on));
}

/// What plays after the song without a gap, or nothing.
#[command]
pub fn queue_song(players: State<Players>, path: Option<PathBuf>) -> adler::Result {
    let next = path.as_ref().map(uri).transpose()?;
    players.with(Plays::Song, |player| player.queue(next.as_deref()));
    Ok(())
}

/// The loudest moments of a song from start to end, `count` of them from 0 to 1.
#[command]
pub async fn waveform(path: PathBuf, count: u32) -> Option<Vec<f32>> {
    peaks(&path, count as usize).await
}
