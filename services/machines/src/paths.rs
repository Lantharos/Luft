use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

/// Where machines live: their settings, drives and snapshots under
/// `~/.local/share/luft-machines`, and what only lasts while they run, such as
/// their control sockets, under `$XDG_RUNTIME_DIR/luft-machines`.
#[derive(Clone)]
pub struct Paths {
    data: PathBuf,
    runtime: PathBuf,
}

impl Paths {
    pub fn from_environment() -> Result<Self> {
        let home = std::env::var_os("HOME").context("HOME isn't set")?;
        let data = std::env::var_os("XDG_DATA_HOME")
            .filter(|path| !path.is_empty())
            .map_or_else(|| Path::new(&home).join(".local/share"), PathBuf::from);
        let runtime = std::env::var_os("XDG_RUNTIME_DIR").context("XDG_RUNTIME_DIR isn't set")?;
        Ok(Self::new(
            data.join("luft-machines"),
            Path::new(&runtime).join("luft-machines"),
        ))
    }

    pub fn new(data: PathBuf, runtime: PathBuf) -> Self {
        Self { data, runtime }
    }

    pub fn machines(&self) -> PathBuf {
        self.data.join("machines")
    }

    pub fn machine(&self, id: &str) -> PathBuf {
        self.machines().join(id)
    }

    pub fn snapshot(&self, id: &str, snapshot: &str) -> PathBuf {
        self.machine(id).join("snapshots").join(snapshot)
    }

    pub fn bases(&self) -> PathBuf {
        self.data.join("bases")
    }

    pub fn templates(&self) -> PathBuf {
        self.data.join("templates")
    }

    pub fn work(&self) -> PathBuf {
        self.data.join("work")
    }

    pub fn run(&self, id: &str) -> PathBuf {
        self.runtime.join(id)
    }
}
