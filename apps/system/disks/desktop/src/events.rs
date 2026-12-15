use luft_disks::systems::Step;
use luft_disks::udisks::snapshot::Snapshot;
use sabine::{AppEvent, SabineWindow};

use crate::actions::plan::moving::MoveProgress;
use crate::images::copy::ImageProgress;
use crate::space::SpaceUpdate;
use crate::trust::Protection;

pub const DISKS_CHANGED: AppEvent<Snapshot> = AppEvent::new("disks.changed");
pub const IMAGE_PROGRESS: AppEvent<ImageProgress<'static>> = AppEvent::new("disks.image");
pub const MOVE_PROGRESS: AppEvent<MoveProgress> = AppEvent::new("disks.plan");
pub const SPACE_UPDATE: AppEvent<SpaceUpdate> = AppEvent::new("space.update");
pub const PROTECTION_CHANGED: AppEvent<Protection> = AppEvent::new("disks.trust");
pub const SYSTEM_STEP: AppEvent<Step> = AppEvent::new("disks.system");
pub const CLOSE_ASKED: AppEvent<()> = AppEvent::new("disks.closeAsked");

pub fn declare(window: SabineWindow) -> SabineWindow {
    window
        .bridge_event(&DISKS_CHANGED)
        .bridge_event(&IMAGE_PROGRESS)
        .bridge_event(&MOVE_PROGRESS)
        .bridge_event(&SPACE_UPDATE)
        .bridge_event(&PROTECTION_CHANGED)
        .bridge_event(&SYSTEM_STEP)
        .bridge_event(&CLOSE_ASKED)
}
