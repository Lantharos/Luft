use sabine::{AppEvent, SabineWindow};

use crate::pty::{TerminalExited, TerminalOutput};

pub const OUTPUT: AppEvent<TerminalOutput> = AppEvent::new("terminal.output");
pub const EXITED: AppEvent<TerminalExited> = AppEvent::new("terminal.exited");

pub fn declare(window: SabineWindow) -> SabineWindow {
    window.bridge_event(&OUTPUT).bridge_event(&EXITED)
}
