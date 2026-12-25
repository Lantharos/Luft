mod ebml;
mod subtitles;

use std::fs::File;
use std::io::BufReader;
use std::path::Path;

use matroska_demuxer::{MatroskaFile, TrackEntry, TrackType};

use super::{Streams, SubtitleTrack};
pub use subtitles::Subtitles;

type Matroska = MatroskaFile<BufReader<File>>;

fn open(path: &Path) -> Result<Matroska, String> {
    let file = File::open(path).map_err(|error| error.to_string())?;
    MatroskaFile::open(BufReader::new(file)).map_err(|error| error.to_string())
}

/// Matroska strings may end in padding.
fn unpadded(text: &str) -> &str {
    text.trim_end_matches('\0')
}

fn codec_name(codec: &str) -> &'static str {
    match codec {
        "V_MPEG4/ISO/AVC" => "H.264",
        "V_MPEGH/ISO/HEVC" => "HEVC",
        "V_AV1" => "AV1",
        "V_VP9" => "VP9",
        "V_VP8" => "VP8",
        "V_MPEG2" => "MPEG-2",
        "V_THEORA" => "Theora",
        "A_AAC" => "AAC",
        "A_AC3" => "Dolby Digital",
        "A_EAC3" => "Dolby Digital Plus",
        "A_TRUEHD" => "Dolby TrueHD",
        "A_OPUS" => "Opus",
        "A_VORBIS" => "Vorbis",
        "A_FLAC" => "FLAC",
        "A_MPEG/L3" => "MP3",
        codec if codec.starts_with("V_MPEG4") => "MPEG-4 Part 2",
        codec if codec.starts_with("A_DTS") => "DTS",
        codec if codec.starts_with("A_PCM") => "PCM",
        _ => "an uncommon format",
    }
}

fn is_text(codec: &str) -> bool {
    matches!(
        codec,
        "S_TEXT/UTF8"
            | "S_TEXT/ASCII"
            | "S_TEXT/WEBVTT"
            | "S_TEXT/ASS"
            | "S_TEXT/SSA"
            | "S_ASS"
            | "S_SSA"
    )
}

fn first_codec(tracks: &[TrackEntry], kind: TrackType) -> Option<&'static str> {
    tracks
        .iter()
        .find(|track| track.track_type() == kind)
        .map(|track| codec_name(unpadded(track.codec_id())))
}

pub fn streams(path: &Path) -> Option<Streams> {
    let file = open(path).ok()?;
    let tracks = file.tracks();
    let subtitles = tracks
        .iter()
        .filter(|track| track.track_type() == TrackType::Subtitle)
        .filter(|track| is_text(unpadded(track.codec_id())))
        .map(|track| SubtitleTrack {
            id: format!("mkv:{}", track.track_number()),
            label: track.name().map(unpadded).map(str::to_string),
            language: track
                .language_bcp47()
                .or(track.language())
                .map(unpadded)
                .filter(|language| *language != "und")
                .map(str::to_string),
            path: None,
        })
        .collect();
    Some(Streams {
        video: first_codec(tracks, TrackType::Video),
        audio: first_codec(tracks, TrackType::Audio),
        subtitles,
    })
}
