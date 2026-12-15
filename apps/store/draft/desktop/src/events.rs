use sabine::{AppEvent, SabineWindow};

use crate::files::watch::FilesChanged;

pub const FILES_CHANGED: AppEvent<FilesChanged> = AppEvent::new("draft.files");

pub fn declare(window: SabineWindow) -> SabineWindow {
    window.bridge_event(&FILES_CHANGED)
}
