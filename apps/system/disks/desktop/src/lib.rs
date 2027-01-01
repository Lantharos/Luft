mod actions;
mod copying;
mod events;
mod images;
mod l10n;
mod launch;
mod requests;
mod space;
mod trust;
mod udisks;

pub use events::Event;
pub use l10n::L10N;
pub use launch::launch;
pub use requests::Request;
pub use space::sysroot;

use actions::plan::underway::Underway;
use copying::partition::Stop;
use events::Events;
use images::Imaging;
use space::Explorer;

/// The computer's drives, and what Disks does with them.
#[derive(Clone)]
pub struct Disks {
    events: Events,
    stop: Stop,
    underway: Underway,
    imaging: Imaging,
    explorer: Explorer,
}

impl Disks {
    /// Tells `listener` about the drives now, and again whenever something changes.
    pub fn watch(listener: impl Fn(Event) + Send + Sync + 'static) -> Self {
        let events = Events::new(listener);
        udisks::watch::start(events.clone());
        trust::watch(events.clone());
        Self {
            events,
            stop: Stop::default(),
            underway: Underway::default(),
            imaging: Imaging::default(),
            explorer: Explorer::default(),
        }
    }
}
