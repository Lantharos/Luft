use sushi::ipc::control::Mode;
use sushi::scene::{Progress, Status};
use sushi::system;

use crate::screen::Fader;

const TELLING: f32 = 30.0;

/// Where a long step began, to tell how much longer it takes.
struct Pace {
    since: f32,
    from: u8,
}

pub struct Activity {
    mode: Mode,
    destination: String,
    title: Option<String>,
    step: Option<(u8, u8)>,
    progress: Option<u8>,
    pace: Option<Pace>,
    left: Option<String>,
    bar: Fader,
    alpha: Fader,
}

fn title(mode: Mode, destination: &str) -> Option<String> {
    match mode {
        Mode::Boot | Mode::Shutdown => None,
        Mode::Upgrade => Some(
            system::name().map_or("Upgrading your system".to_owned(), |name| {
                format!("Upgrading {name}")
            }),
        ),
        Mode::Moving => Some(format!("Moving Luft to {destination}")),
        Mode::Erasing => Some("Erasing this computer".to_owned()),
    }
}

fn left(seconds: f32) -> String {
    let minutes = (seconds / 60.0).round() as u32;
    let time = match minutes {
        0 | 1 => "a minute".to_owned(),
        2..50 => format!("{minutes} minutes"),
        50..90 => "an hour".to_owned(),
        _ => format!("{} hours", (minutes + 30) / 60),
    };
    format!("About {time} left in this step")
}

impl Activity {
    pub fn new() -> Self {
        Self {
            mode: Mode::Boot,
            destination: String::new(),
            title: None,
            step: None,
            progress: None,
            pace: None,
            left: None,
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
        self.step = None;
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

    fn estimate(&mut self, percent: u8, now: f32) -> Option<String> {
        if self.progress.is_none_or(|shown| shown > percent) {
            self.pace = None;
        }
        let pace = self.pace.get_or_insert(Pace {
            since: now,
            from: percent,
        });
        let (taken, done) = (now - pace.since, percent - pace.from);
        (done > 0 && taken >= TELLING)
            .then(|| left(taken / f32::from(done) * f32::from(100 - percent)))
    }

    /// Starts another of the parts the activity has, whose progress goes from 0 to 100 again.
    pub fn set_step(&mut self, number: u8, of: u8, now: f32) {
        self.step = Some((number, of));
        self.pace = None;
        self.set_progress(None, now);
    }

    pub fn set_progress(&mut self, percent: Option<u8>, now: f32) {
        self.left = percent
            .filter(|_| matches!(self.mode, Mode::Upgrade | Mode::Moving))
            .and_then(|percent| self.estimate(percent, now));
        self.progress = percent;
        match percent {
            Some(value) => self.bar.fade_to(f32::from(value) / 100.0, now),
            None => self.bar = Fader::at(0.0),
        }
    }

    fn detail(&self) -> Option<String> {
        let step = self
            .step
            .map(|(number, of)| format!("Step {number} of {of}"));
        match (step, &self.left) {
            (Some(step), Some(left)) => Some(format!("{step}. {left}")),
            (step, left) => step.or_else(|| left.clone()),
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
            detail: self.detail(),
        };
        Some((status, alpha))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_step_says_how_much_longer_it_takes() {
        let mut activity = Activity::new();
        activity.set_mode(Mode::Upgrade, 0.0);
        let mut left = |percent, now| {
            activity.set_progress(Some(percent), now);
            activity.left.clone()
        };
        assert_eq!(left(0, 0.0), None);
        assert_eq!(left(1, 10.0), None);
        assert_eq!(
            left(10, 600.0).as_deref(),
            Some("About 2 hours left in this step")
        );
        assert_eq!(
            left(50, 600.0).as_deref(),
            Some("About 10 minutes left in this step")
        );
        assert_eq!(left(0, 700.0), None);
        assert_eq!(
            left(20, 760.0).as_deref(),
            Some("About 4 minutes left in this step")
        );
    }
}
