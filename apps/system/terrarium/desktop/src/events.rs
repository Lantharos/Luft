use luft_machines::types::Machine;
use sabine::{BridgeEvent, SabineWindow};
use serde::Serialize;
use specta::Type;

use crate::display::cursor::Cursor;

pub const MACHINE_CHANGED: BridgeEvent<Machine> = BridgeEvent::new("machines.changed");
pub const MACHINE_REMOVED: BridgeEvent<String> = BridgeEvent::new("machines.removed");
pub const THUMBNAIL_CHANGED: BridgeEvent<String> = BridgeEvent::new("machines.thumbnail");
pub const DISPLAY: BridgeEvent<DisplayEvent> = BridgeEvent::new("display");

#[derive(Serialize, Type)]
pub struct DisplayEvent {
    pub display: String,
    pub change: DisplayChange,
}

#[derive(Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum DisplayChange {
    /// The machine's screen changed size, in its own pixels.
    Size {
        width: u32,
        height: u32,
    },
    Cursor(Cursor),
    /// Where the machine draws its pointer, for when it moves it itself.
    Pointer {
        x: i32,
        y: i32,
        shown: bool,
    },
    /// Whether the machine takes the pointer where it is, or only movement.
    Absolute {
        absolute: bool,
    },
    Ended,
}

pub fn declare(window: SabineWindow) -> SabineWindow {
    window
        .bridge_event(&MACHINE_CHANGED)
        .bridge_event(&MACHINE_REMOVED)
        .bridge_event(&THUMBNAIL_CHANGED)
        .bridge_event(&DISPLAY)
}
