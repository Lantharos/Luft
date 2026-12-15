use luft_app::thumbnails::ThumbnailBatch;
use sabine::{AppEvent, SabineWindow};

pub const THUMBNAILS_READY: AppEvent<ThumbnailBatch> = AppEvent::new("easel.thumbnails");
pub const MODELS_CHANGED: AppEvent<()> = AppEvent::new("easel.models");
pub const AI_PROGRESS: AppEvent<f64> = AppEvent::new("easel.ai");

pub fn declare(window: SabineWindow) -> SabineWindow {
    window
        .bridge_event(&THUMBNAILS_READY)
        .bridge_event(&MODELS_CHANGED)
        .bridge_event(&AI_PROGRESS)
}
