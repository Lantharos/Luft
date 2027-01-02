use std::fs;
use std::path::Path;

use serde::Serialize;
use specta::Type;

use crate::folder::kinds::extension;

const KINDS: [&str; 2] = ["srt", "vtt"];

/// Subtitles in a file of their own, beside the video.
#[derive(Serialize, Type)]
pub struct SubtitleFile {
    path: String,
    /// Its code, such as `de`.
    language: Option<String>,
    title: String,
}

/// The files that are named after a video, such as `Film.de.srt`.
pub fn subtitle_files(video: &Path) -> Vec<SubtitleFile> {
    let (Some(folder), Some(stem)) = (video.parent(), video.file_stem()) else {
        return Vec::new();
    };
    let stem = stem.to_string_lossy();
    let mut files: Vec<SubtitleFile> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| KINDS.contains(&extension(path).as_str()))
        .filter_map(|path| {
            let name = path.file_stem()?.to_string_lossy();
            let rest = name.strip_prefix(stem.as_ref())?;
            if !rest.is_empty() && !rest.starts_with('.') {
                return None;
            }
            let label = rest.trim_start_matches('.');
            let coded = matches!(label.len(), 2..=3)
                && label.chars().all(|letter| letter.is_ascii_alphabetic());
            Some(SubtitleFile {
                language: coded.then(|| label.to_lowercase()),
                title: match label {
                    "" => path.file_name()?.to_string_lossy().into_owned(),
                    label => label.to_owned(),
                },
                path: path.to_string_lossy().into_owned(),
            })
        })
        .collect();
    files.sort_by(|a, b| a.path.cmp(&b.path));
    files
}
