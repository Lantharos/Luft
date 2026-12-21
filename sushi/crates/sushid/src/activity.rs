use sushi::ipc::control::Mode;
use sushi::scene::{Progress, Status};
use sushi::system;

use crate::screen::Fader;

pub struct Activity {
    mode: Mode,
    destination: String,
    title: Option<String>,
    progress: Option<u8>,
    bar: Fader,
    alpha: Fader,
}

fn title(mode: Mode, destination: &str) -> Option<String> {
    match mode {
        Mode::Boot | Mode::Shutdown => None,
        Mode::Updates => Some("Installing updates".to_owned()),
        Mode::Upgrade => Some(
            system::name().map_or("Upgrading your system".to_owned(), |name| {
                format!("Upgrading {name}")
            }),
        ),
        Mode::Firmware => Some("Updating firmware".to_owned()),
        Mode::Moving => Some(format!("Moving Luft to {destination}")),
        Mode::Erasing => Some("Erasing this computer".to_owned()),
    }
}

impl Activity {
    pub fn new() -> Self {
        Self {
            mode: Mode::Boot,
            destination: String::new(),
            title: None,
            progress: None,
            bar: Fader::at(0.0),
            alpha: Fader::at(0.0),
        }
    }

    pub fn set_mode(&mut self, mode: Mode, now: f32) {
        if mode == self.mode {
            return;
        }
        eprintln!("Showing {}", mode.name());
        self.mode = mode;
        match title(mode, &self.destination) {
            Some(title) => {
                self.title = Some(title);
                self.alpha.fade_to(1.0, now);
            }
            None => self.alpha.fade_to(0.0, now),
        }
    }

    pub fn move_to(&mut self, destination: String, now: f32) {
        self.destination = destination;
        self.set_mode(Mode::Moving, now);
    }

    pub fn set_progress(&mut self, percent: Option<u8>, now: f32) {
        self.progress = percent;
        match percent {
            Some(value) => self.bar.fade_to(f32::from(value) / 100.0, now),
            None => self.bar = Fader::at(0.0),
        }
    }

    pub fn is_starting(&self) -> bool {
        self.mode == Mode::Boot
    }

    pub fn is_showing(&self) -> bool {
        title(self.mode, &self.destination).is_some()
    }

    pub fn is_animating(&self, now: f32) -> bool {
        let waiting = self.progress.is_none() && self.alpha.value(now) > 0.0;
        waiting || !self.alpha.settled(now) || !self.bar.settled(now)
    }

    pub fn status(&self, now: f32) -> Option<(Status, f32)> {
        let alpha = self.alpha.value(now);
        let title = self.title.clone().filter(|_| alpha > 0.0)?;
        let keep_on = match self.mode {
            Mode::Moving | Mode::Erasing => "Keep the computer on and plugged in.",
            _ => "Don't turn off your computer.",
        };
        let note = match self.progress {
            Some(percent) => format!("{percent}% complete. {keep_on}"),
            None => keep_on.to_owned(),
        };
        let status = Status {
            title,
            progress: match self.progress {
                Some(_) => Progress::Known(self.bar.value(now)),
                None => Progress::Waiting(now),
            },
            note,
            detail: None,
        };
        Some((status, alpha))
    }
}
