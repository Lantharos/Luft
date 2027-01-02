use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

/// Where machines live: their settings, drives and snapshots under
/// `~/.local/share/luft-machines`, and what only lasts while they run, such as
/// their control sockets, under `$XDG_RUNTIME_DIR/luft-machines`.
#[derive(Clone)]
pub struct Paths {
    data: PathBuf,
    runtime: PathBuf,
    cache: PathBuf,
}

impl Paths {
    pub fn from_environment() -> Result<Self> {
        let home = std::env::var_os("HOME").context("HOME isn't set")?;
        let base = |variable: &str, fallback: &str| {
            std::env::var_os(variable)
                .filter(|path| !path.is_empty())
                .map_or_else(|| Path::new(&home).join(fallback), PathBuf::from)
        };
        let runtime = std::env::var_os("XDG_RUNTIME_DIR").context("XDG_RUNTIME_DIR isn't set")?;
        Ok(Self::new(
            base("XDG_DATA_HOME", ".local/share").join("luft-machines"),
            Path::new(&runtime).join("luft-machines"),
            base("XDG_CACHE_HOME", ".cache").join("luft-machines"),
        ))
    }

    pub fn new(data: PathBuf, runtime: PathBuf, cache: PathBuf) -> Self {
        Self {
            data,
            runtime,
            cache,
        }
    }

    /// `$XDG_DATA_HOME`, where the app launcher looks for apps.
    pub fn data_home(&self) -> PathBuf {
        self.data
            .parent()
            .expect("machines live in a folder of the data home")
            .to_path_buf()
    }

    /// `$XDG_RUNTIME_DIR`.
    pub fn runtime_home(&self) -> &Path {
        self.runtime
            .parent()
            .expect("machines run in a folder of the runtime folder")
    }

    pub fn cache(&self) -> &Path {
        &self.cache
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
