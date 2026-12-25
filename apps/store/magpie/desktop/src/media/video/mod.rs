mod external;
mod matroska;
mod mp4;
mod reader;

use std::path::Path;

use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::folder::kinds::extension;
use crate::l10n::L10N;
use reader::Found;
pub use reader::{SubtitleReader, SubtitlesFound};

#[derive(Serialize, Default, Type)]
pub struct VideoInfo {
    video: Option<&'static str>,
    audio: Option<&'static str>,
    subtitles: Vec<SubtitleTrack>,
}

#[derive(Serialize, Type)]
pub struct SubtitleTrack {
    id: String,
    label: Option<String>,
    language: Option<String>,
    path: Option<String>,
}

#[derive(Clone, Serialize, Type)]
pub struct Cue {
    start: f64,
    end: f64,
    text: String,
}

struct Streams {
    video: Option<&'static str>,
    audio: Option<&'static str>,
    subtitles: Vec<SubtitleTrack>,
}

pub fn info(path: &Path) -> VideoInfo {
    let streams = match extension(path).as_str() {
        "mkv" | "webm" => matroska::streams(path),
        _ => mp4::streams(path),
    };
    let mut info = streams
        .map(|streams| VideoInfo {
            video: streams.video,
            audio: streams.audio,
            subtitles: streams.subtitles,
        })
        .unwrap_or_default();
    info.subtitles.splice(0..0, external::find(path));
    info
}

fn cues(path: &Path, id: &str, position: f64, found: &mut Found) -> Result<(), String> {
    let unknown = || t!(L10N, "magpie-video-unknown-track");
    match id.split_once(':') {
        Some(("mkv", track)) => {
            matroska::Subtitles::open(path, track.parse().map_err(|_| unknown())?)?
                .read(position, found);
        }
        Some(("mp4", track)) => {
            mp4::cues(path, track.parse().map_err(|_| unknown())?)?
                .into_iter()
                .for_each(|cue| found.push(cue));
        }
        _ => return Err(unknown()),
    }
    Ok(())
}
