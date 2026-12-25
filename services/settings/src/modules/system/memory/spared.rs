use std::fs;
use std::ops::RangeInclusive;

use super::cgroup::{Unit, UserManager};

/// What apps run with: 200 for most, 300 for Chromium's tabs and 0 for its other processes. Work
/// that asked to go first has more and stays first, also inside the app in front.
const USUAL: RangeInclusive<i32> = 0..=300;
/// Puts all of those below every other app and above the session's own services.
const HEAD_START: i32 = 400;

/// Keeps the kernel's OOM killer off one app for as long as others can go first.
pub struct Spared {
    manager: UserManager,
    unit: Option<String>,
}

impl Spared {
    pub fn new(manager: UserManager) -> Self {
        let spared = Self {
            manager,
            unit: None,
        };
        spared.release();
        spared
    }

    pub fn keep(&mut self, unit: Option<&Unit>) {
        let name = unit.map(|unit| &unit.name);
        if self.unit.as_ref() != name {
            if self.unit.is_some() {
                self.release();
            }
            self.unit = name.cloned();
        }
        if let Some(unit) = unit {
            shift(unit, USUAL, -HEAD_START);
        }
    }

    /// Looks through every app, since one the spared app started inherits its scores.
    fn release(&self) {
        let spared = USUAL.start() - HEAD_START..=USUAL.end() - HEAD_START;
        for unit in self.manager.apps() {
            shift(&unit, spared.clone(), HEAD_START);
        }
    }
}

/// Leaves out what runs as someone else, such as under `sudo`.
fn shift(unit: &Unit, from: RangeInclusive<i32>, by: i32) {
    for pid in unit.processes() {
        if let Some(score) = score(pid).filter(|score| from.contains(score)) {
            let _ = fs::write(score_file(pid), (score + by).to_string());
        }
    }
}

fn score(pid: u32) -> Option<i32> {
    fs::read_to_string(score_file(pid))
        .ok()?
        .trim()
        .parse()
        .ok()
}

fn score_file(pid: u32) -> String {
    format!("/proc/{pid}/oom_score_adj")
}
