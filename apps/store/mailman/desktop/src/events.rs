use sabine::{AppEvent, SabineWindow};

use crate::sync::{BodyArrived, OutboxEvent, SyncStatus};

pub const CHANGED: AppEvent<i64> = AppEvent::new("mailman.changed");
pub const STATUS: AppEvent<SyncStatus> = AppEvent::new("mailman.status");
pub const OPEN_THREAD: AppEvent<()> = AppEvent::new("mailman.open");
pub const OUTBOX: AppEvent<OutboxEvent> = AppEvent::new("mailman.outbox");
pub const BODY: AppEvent<BodyArrived> = AppEvent::new("mailman.body");
pub const IMAGES: AppEvent<Vec<(String, Option<String>)>> = AppEvent::new("mailman.images");
pub const IDENTITIES: AppEvent<i64> = AppEvent::new("mailman.identities");
pub const RETURNED: AppEvent<String> = AppEvent::new("mailman.returned");
pub const CLOSE_ASKED: AppEvent<()> = AppEvent::new("mailman.closeAsked");

pub fn declare(window: SabineWindow) -> SabineWindow {
    window
        .bridge_event(&CHANGED)
        .bridge_event(&STATUS)
        .bridge_event(&OPEN_THREAD)
        .bridge_event(&OUTBOX)
        .bridge_event(&BODY)
        .bridge_event(&IMAGES)
        .bridge_event(&IDENTITIES)
        .bridge_event(&RETURNED)
        .bridge_event(&CLOSE_ASKED)
}
