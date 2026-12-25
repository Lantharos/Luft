use std::io::Read;
use std::path::Path;
use std::process::{Child, Command, Stdio};

use anyhow::Result;

/// Adds up the size of a folder beside other work, letting that use the drive first. Dropping it
/// stops it, so the folder can be unmounted.
pub struct Measuring(Child);

impl Measuring {
    pub fn start(folder: &Path) -> Result<Self> {
        let child = Command::new("ionice")
            .args(["--class", "idle", "du"])
            .args(["--summarize", "--one-file-system", "--bytes"])
            .arg(folder)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()?;
        Ok(Self(child))
    }

    pub fn size(mut self) -> Option<u64> {
        let mut text = String::new();
        self.0.stdout.take()?.read_to_string(&mut text).ok()?;
        text.split_whitespace().next()?.parse().ok()
    }
}

impl Drop for Measuring {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}
