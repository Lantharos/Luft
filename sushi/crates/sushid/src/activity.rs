use sushi::ipc::control::Mode;
use sushi::scene::Status;

use crate::screen::Fader;

const TITLE: &str = "Erasing this computer";
const NOTE: &str = "Keep the computer on and plugged in.";

pub struct Activity {
    mode: Mode,
    alpha: Fader,
}

impl Activity {
    pub fn new() -> Self {
        Self {
            mode: Mode::Boot,
            alpha: Fader::at(0.0),
        }
    }

    pub fn set_mode(&mut self, mode: Mode, now: f32) {
        if mode == self.mode {
            return;
        }
        eprintln!("Showing {}", mode.name());
        self.mode = mode;
        self.alpha
            .fade_to(if self.is_showing() { 1.0 } else { 0.0 }, now);
    }

    pub fn is_starting(&self) -> bool {
        self.mode == Mode::Boot
    }

    pub fn is_showing(&self) -> bool {
        self.mode == Mode::Erasing
    }

    pub fn is_animating(&self, now: f32) -> bool {
        self.alpha.value(now) > 0.0 || !self.alpha.settled(now)
    }

    pub fn status(&self, now: f32) -> Option<(Status, f32)> {
        let alpha = self.alpha.value(now);
        let status = Status {
            title: TITLE,
            note: NOTE,
            seconds: now,
        };
        (alpha > 0.0).then_some((status, alpha))
    }
}
