use std::path::Path;

use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Image,
    Video,
    Audio,
    Document,
    Font,
}

const IMAGES: [&str; 29] = [
    "jpg", "jpeg", "jpe", "jfif", "png", "apng", "gif", "webp", "avif", "svg", "svgz", "bmp",
    "ico", "cur", "heic", "heif", "hif", "jxl", "tif", "tiff", "tga", "qoi", "exr", "jp2", "j2k",
    "pnm", "ppm", "pgm", "pbm",
];
const VIDEOS: [&str; 9] = [
    "mp4", "m4v", "webm", "mkv", "mov", "ogv", "3gp", "avi", "ts",
];
const AUDIO: [&str; 11] = [
    "mp3", "flac", "ogg", "oga", "opus", "wav", "m4a", "aac", "weba", "mka", "m4b",
];
const DOCUMENTS: [&str; 1] = ["pdf"];
const FONTS: [&str; 6] = ["ttf", "otf", "ttc", "otc", "woff", "woff2"];

const KINDS: [(Kind, &[&str]); 5] = [
    (Kind::Image, &IMAGES),
    (Kind::Video, &VIDEOS),
    (Kind::Audio, &AUDIO),
    (Kind::Document, &DOCUMENTS),
    (Kind::Font, &FONTS),
];

pub fn extension(path: &Path) -> String {
    path.extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
}

pub fn kind(path: &Path) -> Option<Kind> {
    let extension = extension(path);
    KINDS
        .into_iter()
        .find(|(_, extensions)| extensions.contains(&extension.as_str()))
        .map(|(kind, _)| kind)
}

/// What the names of everything Magpie opens end in.
pub fn extensions() -> Vec<&'static str> {
    KINDS
        .into_iter()
        .flat_map(|(_, extensions)| extensions)
        .copied()
        .collect()
}
