use std::sync::Arc;

use luft_disks::systems::{Step, System};
use luft_disks::udisks::snapshot::Snapshot;

use crate::actions::formatting::Support;
use crate::actions::plan::moving::{InterruptedMove, MoveProgress};
use crate::images::copy::ImageProgress;
use crate::space::SpaceUpdate;
use crate::trust::Protection;

/// Something that changed, or how far work is.
pub enum Event {
    Drives(Snapshot),
    Formats(Vec<Support>),
    Systems(Vec<System>),
    Interrupted(Vec<InterruptedMove>),
    Protection(Protection),
    Image(ImageProgress),
    Move(MoveProgress),
    Space(SpaceUpdate),
    Removing(Step),
}

#[derive(Clone)]
pub struct Events(Arc<dyn Fn(Event) + Send + Sync>);

impl Events {
    pub fn new(listener: impl Fn(Event) + Send + Sync + 'static) -> Self {
        Self(Arc::new(listener))
    }

    pub fn emit(&self, event: Event) {
        (self.0)(event);
    }
}
