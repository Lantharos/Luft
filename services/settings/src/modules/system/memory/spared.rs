use std::collections::HashMap;
use std::fs;
use std::io;

use super::cgroup::Unit;

/// Apps start at 200 and Chromium puts its tabs at 300, a fifth and more of the computer's memory
/// ahead of this. The session's own services stay below it.
const SPARED: i32 = 0;

/// Keeps the kernel's OOM killer off one app for as long as others can go first.
#[derive(Default)]
pub struct Spared {
    unit: Option<Unit>,
    before: HashMap<u32, i32>,
}

impl Spared {
    pub fn keep(&mut self, unit: Option<&Unit>) {
        if self.unit.as_ref().map(|held| &held.name) != unit.map(|unit| &unit.name) {
            self.release();
            self.unit = unit.cloned();
        }
        for pid in unit.map(Unit::processes).unwrap_or_default() {
            if let Some(score) = score(pid).filter(|&score| score > SPARED)
                && set_score(pid, SPARED).is_ok()
            {
                self.before.insert(pid, score);
            }
        }
    }

    fn release(&mut self) {
        let before = std::mem::take(&mut self.before);
        let (Some(unit), Some(&started_at)) = (self.unit.take(), before.values().min()) else {
            return;
        };
        for pid in unit.processes() {
            if score(pid) == Some(SPARED) {
                let score = before.get(&pid).copied().unwrap_or(started_at);
                if let Err(error) = set_score(pid, score) {
                    eprintln!("Couldn't stop sparing {}: {error}", unit.name);
                }
            }
        }
    }
}

fn score(pid: u32) -> Option<i32> {
    fs::read_to_string(format!("/proc/{pid}/oom_score_adj"))
        .ok()?
        .trim()
        .parse()
        .ok()
}

fn set_score(pid: u32, score: i32) -> io::Result<()> {
    fs::write(format!("/proc/{pid}/oom_score_adj"), score.to_string())
}

#[cfg(test)]
mod tests {
    use std::process::{Child, Command};

    use super::*;

    struct App {
        process: Child,
        folder: tempfile::TempDir,
    }

    impl App {
        fn start(score: i32) -> Self {
            let process = Command::new("sleep").arg("60").spawn().unwrap();
            set_score(process.id(), score).unwrap();
            let folder = tempfile::tempdir().unwrap();
            fs::write(folder.path().join("cgroup.procs"), process.id().to_string()).unwrap();
            Self { process, folder }
        }

        fn unit(&self, name: &str) -> Unit {
            Unit {
                name: name.to_owned(),
                bytes: 0,
                slices: Vec::new(),
                path: self.folder.path().to_owned(),
            }
        }

        fn score(&self) -> Option<i32> {
            score(self.process.id())
        }
    }

    impl Drop for App {
        fn drop(&mut self) {
            self.process.kill().unwrap();
            self.process.wait().unwrap();
        }
    }

    #[test]
    fn spares_one_app_at_a_time() {
        let (browser, editor) = (App::start(300), App::start(200));
        let mut spared = Spared::default();
        spared.keep(Some(&browser.unit("browser")));
        assert_eq!((browser.score(), editor.score()), (Some(0), Some(200)));
        spared.keep(Some(&editor.unit("editor")));
        assert_eq!((browser.score(), editor.score()), (Some(300), Some(0)));
        spared.keep(None);
        assert_eq!((browser.score(), editor.score()), (Some(300), Some(200)));
    }
}
