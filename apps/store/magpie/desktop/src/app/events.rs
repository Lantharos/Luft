use luft_app::thumbnails::ThumbnailBatch;
use sabine::{AppEvent, SabineWindow};

use crate::folder::Listing;
use crate::media::video::SubtitlesFound;
use crate::mpris::MediaAction;

pub const FOLDER_CHANGED: AppEvent<Listing> = AppEvent::new("magpie.folder");
pub const THUMBNAILS_READY: AppEvent<ThumbnailBatch> = AppEvent::new("magpie.thumbnails");
pub const MEDIA_ACTION: AppEvent<MediaAction> = AppEvent::new("magpie.media");
pub const SUBTITLES: AppEvent<SubtitlesFound> = AppEvent::new("magpie.subtitles");

pub fn declare(window: SabineWindow) -> SabineWindow {
    window
        .bridge_event(&FOLDER_CHANGED)
        .bridge_event(&THUMBNAILS_READY)
        .bridge_event(&MEDIA_ACTION)
        .bridge_event(&SUBTITLES)
}
