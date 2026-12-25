//! What QEMU builds a machine from. Saved memory only loads into the
//! hardware it was saved on, whatever the machine's settings or this
//! computer's QEMU became since, so it's kept beside that memory.

use std::path::Path;

use anyhow::{Context, Result};
use luft_machines::types::{Graphics, Kind, Memory};
use serde::{Deserialize, Serialize};

use crate::config::{Config, write_atomically};
use crate::host::Host;

/// What Windows starts with; hv-balloon adds the rest as it needs it, so
/// Windows never zeroes memory it wasn't given.
const WINDOWS_START_MB: u32 = 4096;
/// Windows Setup gets what Windows 11 asks a computer to have, and more.
const WINDOWS_INSTALL_MB: u32 = 8192;

/// Whether what a machine writes stays. Drives that are kept are written
/// straight through, those thrown away through the page cache without flushing.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Keep {
    Kept,
    Throwaway,
}

impl Keep {
    pub fn unless(fresh: bool) -> Self {
        if fresh { Self::Throwaway } else { Self::Kept }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub struct Setup {
    /// QEMU's machine type with its version, such as `pc-q35-11.1`.
    pub machine: String,
    pub processors: u32,
    /// The memory it starts with.
    pub memory_mb: u32,
    /// The memory hv-balloon can add later.
    pub more_mb: u32,
    /// Whether its memory is set aside for it alone.
    pub reserved: bool,
    pub graphics: Graphics,
    pub keep: Keep,
}

impl Setup {
    /// What a machine starts with from cold.
    pub async fn new(config: &Config, host: &Host) -> Result<Self> {
        let windows = config.kind == Kind::Windows;
        let reserved = matches!(config.limits.memory, Memory::Reserved { .. });
        let total = config.memory_mb(host);
        let memory_mb = match (windows && !reserved, config.installing) {
            (false, _) => total,
            (true, true) => WINDOWS_INSTALL_MB.min(total),
            (true, false) => WINDOWS_START_MB.min(total),
        };
        Ok(Self {
            machine: host.machine().await?.to_owned(),
            processors: if windows { host.cores } else { host.processors },
            memory_mb,
            more_mb: total - memory_mb,
            reserved,
            graphics: config.graphics,
            keep: Keep::unless(config.fresh && !config.installing),
        })
    }

    pub fn can_save_memory(&self) -> bool {
        self.graphics == Graphics::Standard
    }

    pub fn load(file: &Path) -> Result<Self> {
        let text =
            std::fs::read_to_string(file).with_context(|| format!("reading {}", file.display()))?;
        toml::from_str(&text).with_context(|| format!("reading {}", file.display()))
    }

    pub fn save(&self, file: &Path) -> Result<()> {
        write_atomically(
            file,
            toml::to_string(self)
                .expect("machine setups serialize")
                .as_bytes(),
        )
    }
}
