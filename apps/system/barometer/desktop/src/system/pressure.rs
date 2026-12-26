use std::io;
use std::path::Path;

use serde::Serialize;
use specta::Type;

use super::procfile::ProcFile;

/// How much of the time something waited for a drive, and how much of it everything that had work to do did.
#[derive(Serialize, Clone, Copy, Default, Type)]
pub struct Waiting {
    pub some: f32,
    full: f32,
}

#[derive(Clone, Copy)]
pub struct Waited {
    pub some: u64,
    full: u64,
}

impl Waited {
    fn parse(text: &str) -> Option<Self> {
        let total = |line: &str| line.rsplit_once("total=")?.1.parse().ok();
        let mut lines = text.lines();
        Some(Self {
            some: total(lines.next()?)?,
            full: total(lines.next()?)?,
        })
    }
}

pub struct Pressure(ProcFile);

impl Pressure {
    pub fn open(path: impl AsRef<Path>) -> io::Result<Self> {
        ProcFile::open(path).map(Self)
    }

    pub fn waited(&mut self) -> Option<Waited> {
        Waited::parse(self.0.text().ok()?)
    }
}

pub struct SystemPressure {
    io: Pressure,
    previous: Option<Waited>,
}

impl SystemPressure {
    pub fn new() -> io::Result<Self> {
        Ok(Self {
            io: Pressure::open("/proc/pressure/io")?,
            previous: None,
        })
    }

    pub fn sample(&mut self, elapsed: f64) -> Waiting {
        let Some(now) = self.io.waited() else {
            return Waiting::default();
        };
        let before = self.previous.replace(now).unwrap_or(now);
        Waiting {
            some: share(now.some - before.some, elapsed),
            full: share(now.full - before.full, elapsed),
        }
    }
}

pub fn share(waited_usec: u64, elapsed: f64) -> f32 {
    (waited_usec as f64 / (elapsed * 1e6) * 100.0).min(100.0) as f32
}
