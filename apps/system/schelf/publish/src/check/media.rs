use std::path::Path;

use super::issues::{Issue, Level};
use crate::artifacts::images::{Image, sniff_image};
use crate::artifacts::videos::{Video, sniff_video};
use crate::schema::join_config_path;
use crate::schema::listing::{ListingToml, MAX_VIDEO_EDGE, MAX_VIDEO_SECONDS, MIN_VIDEO_EDGE};

const MIN_SCREENSHOT_EDGE: u32 = 640;
const MIN_ICON_EDGE: u32 = 256;
const MAX_MEDIA_BYTES: usize = 8 * 1024 * 1024;

fn image_at(root: &Path, path: &str) -> Option<Option<Image>> {
    std::fs::read(root.join(path))
        .ok()
        .map(|bytes| sniff_image(&bytes, true))
}

/// Why a video can't be shown when its app is featured, to follow the file's name.
fn video_problem(bytes: &[u8]) -> Option<String> {
    if bytes.len() > MAX_MEDIA_BYTES {
        return Some("is over 8 MB".to_owned());
    }
    let Some(Video {
        width,
        height,
        seconds,
    }) = sniff_video(bytes)
    else {
        return Some("isn't a WebM with VP8, VP9 or AV1 video".to_owned());
    };
    if width.min(height) < MIN_VIDEO_EDGE || width.max(height) > MAX_VIDEO_EDGE {
        Some(format!(
            "is {width}×{height}; videos are {MIN_VIDEO_EDGE} to {MAX_VIDEO_EDGE} pixels on each side"
        ))
    } else if seconds == 0.0 {
        Some("doesn't say how long it is".to_owned())
    } else if seconds > MAX_VIDEO_SECONDS {
        Some(format!(
            "is {} seconds long; videos are up to {MAX_VIDEO_SECONDS}",
            seconds.ceil()
        ))
    } else {
        None
    }
}

/// What's wrong with the listing's icon, screenshots and video.
pub fn media_issues(root: &Path, folder: &str, file: &str, listing: &ListingToml) -> Vec<Issue> {
    let mut issues = Vec::new();
    let mut problem = |key: &str, message: String| {
        issues.push(Issue::new(Level::Error, file, Some(key), message));
    };
    if let Some(icon) = &listing.icon {
        match image_at(root, &join_config_path(&[folder, icon])) {
            None => problem("icon", format!("{icon} isn't in {folder}")),
            Some(None) => problem("icon", format!("{icon} isn't a PNG, JPEG, WebP or SVG")),
            Some(Some(image)) if image.width != image.height => {
                problem("icon", format!("{icon} isn't square"))
            }
            Some(Some(image)) if image.extension != "svg" && image.width < MIN_ICON_EDGE => {
                problem(
                    "icon",
                    format!(
                        "{icon} is {} pixels wide; icons are an SVG or at least {MIN_ICON_EDGE} pixels",
                        image.width
                    ),
                )
            }
            Some(Some(_)) => {}
        }
    }
    for (index, entry) in listing.screenshots.iter().flatten().enumerate() {
        let shot = entry.file();
        let key = format!("screenshots.{index}");
        match image_at(root, &join_config_path(&[folder, shot])) {
            None => problem(&key, format!("{shot} isn't in {folder}")),
            Some(image) if image.is_none_or(|image| image.extension == "svg") => {
                problem(&key, format!("{shot} isn't a PNG, JPEG or WebP"))
            }
            Some(Some(image)) if image.width.min(image.height) < MIN_SCREENSHOT_EDGE => problem(
                &key,
                format!(
                    "{shot} is {}×{}; screenshots are at least {MIN_SCREENSHOT_EDGE} pixels on each side",
                    image.width, image.height
                ),
            ),
            Some(_) => {}
        }
    }
    if let Some(video) = &listing.video {
        match std::fs::read(root.join(join_config_path(&[folder, video]))) {
            Err(_) => problem("video", format!("{video} isn't in {folder}")),
            Ok(bytes) => {
                if let Some(wrong) = video_problem(&bytes) {
                    problem("video", format!("{video} {wrong}"));
                }
            }
        }
    }
    issues
}
