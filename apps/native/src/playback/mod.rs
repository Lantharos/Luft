//! Plays videos and songs for the apps, into a frame of their interface.

mod codecs;
mod facts;
mod frames;
mod peaks;
mod player;
mod sound;
mod stills;
mod streams;
mod subtitles;

use serde::Serialize;

pub use facts::{Facts, facts};
pub use peaks::peaks;
pub use player::Player;
pub use stills::Stills;

/// How something starts playing.
#[derive(Clone, Copy, Debug)]
pub struct Opening {
    /// Whether its picture is wanted, and not only its sound.
    pub video: bool,
    /// Where it starts, in milliseconds.
    pub at: Option<u64>,
    pub playing: bool,
    pub muted: bool,
    /// From 0 to 1.
    pub volume: f64,
    pub rate: f64,
}

/// What a player says as it plays. Times are in milliseconds.
#[derive(Clone, Debug)]
pub enum Told {
    Opened {
        duration: Option<u64>,
        /// The shape the video is meant to be seen in.
        size: Option<(u32, u32)>,
        subtitles: Vec<Track>,
        seekable: bool,
    },
    /// Comes with every change, and four times a second while it plays.
    State {
        position: u64,
        duration: Option<u64>,
        playing: bool,
    },
    /// What is being said now, or nothing.
    Subtitle(Option<String>),
    /// How loud each pitch is, and the low, middle and high ones together.
    Bands {
        bands: [u8; BANDS],
        energy: [f32; 3],
    },
    /// The queued file took over without a gap.
    Next,
    Ended,
    Failed {
        /// The formats nothing here can decode, by the names people know.
        codecs: Vec<String>,
    },
}

/// How many pitches [`Told::Bands`] tells apart.
pub const BANDS: usize = 64;

/// Subtitles inside a video.
#[derive(Clone, Debug, PartialEq, Serialize, specta::Type)]
pub struct Track {
    pub id: String,
    /// Its code, such as `de`.
    pub language: Option<String>,
    pub title: Option<String>,
}
