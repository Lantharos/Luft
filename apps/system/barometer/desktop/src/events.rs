use sabine::{AppEvent, Bytes, SabineWindow};

use crate::system::{Devices, Tick};
use crate::tasks::groups::Entry;
use crate::tasks::{Catalog, Wait};

pub const DEVICES: AppEvent<&'static Devices> = AppEvent::new("barometer.devices");
pub const TICK: AppEvent<&'static Tick> = AppEvent::new("barometer.tick");
pub const ENTRIES: AppEvent<&'static [Entry]> = AppEvent::new("barometer.entries");
pub const WAITS: AppEvent<&'static [Wait]> = AppEvent::new("barometer.waits");
pub const CATALOG: AppEvent<&'static Catalog> = AppEvent::new("barometer.catalog");
pub const PROCESSES: AppEvent<Bytes> = AppEvent::new("barometer.processes");

pub fn declare(window: SabineWindow) -> SabineWindow {
    window
        .bridge_event(&DEVICES)
        .bridge_event(&TICK)
        .bridge_event(&ENTRIES)
        .bridge_event(&WAITS)
        .bridge_event(&CATALOG)
        .bridge_event(&PROCESSES)
}
