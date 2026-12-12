use std::fs;
use std::io::Write;
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;

use anyhow::{Context, Result};
use luft_machines::types::{Account, Graphics, Kind, Limits, Memory, Origin, Snapshot};
use rand::RngExt;
use serde::{Deserialize, Serialize};

use crate::host::Host;

pub const FILE: &str = "machine.toml";

/// A machine as it is kept on disk, in `machine.toml` beside its drives.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub struct Config {
    pub name: String,
    pub kind: Kind,
    pub image: Option<String>,
    pub disc: Option<String>,
    pub limits: Limits,
    pub disk_gb: u32,
    pub graphics: Graphics,
    pub fresh: bool,
    pub origin: Origin,
    pub created: i64,
    /// The installed image the machine's drive grew from.
    pub base: Option<String>,
    /// The warm template the machine's drive grew from.
    pub template: Option<String>,
    /// Whether the machine still is exactly its template, so starting it
    /// wakes the template instead of starting from cold.
    pub pristine: bool,
    pub account: Option<Account>,
    #[serde(default)]
    pub snapshots: Vec<Snapshot>,
    /// Windows: whether it's still installing itself from its discs.
    #[serde(default)]
    pub installing: bool,
    /// Windows: what the guest agent checks the service by, which stays the
    /// same for the machine's life because Windows reads it only as it starts.
    #[serde(default)]
    pub token: Option<String>,
    #[serde(default)]
    pub seamless: bool,
}

impl Config {
    pub fn load(folder: &Path) -> Result<Self> {
        let text = fs::read_to_string(folder.join(FILE))
            .with_context(|| format!("reading {}", folder.display()))?;
        toml::from_str(&text).with_context(|| format!("reading {}", folder.display()))
    }

    pub fn save(&self, folder: &Path) -> Result<()> {
        write_atomically(
            &folder.join(FILE),
            toml::to_string(self).expect("configs serialize").as_bytes(),
        )
    }

    pub fn can_save_memory(&self) -> bool {
        self.graphics == Graphics::Standard
    }

    /// The memory the machine sees, in MB: most of the computer's unless
    /// it's capped or reserved.
    pub fn memory_mb(&self, host: &Host) -> u32 {
        match self.limits.memory {
            Memory::Shared => host.memory_mb,
            Memory::Capped { mb } | Memory::Reserved { mb } => mb,
        }
    }
}

pub fn write_atomically(path: &Path, contents: &[u8]) -> Result<()> {
    let partial = path.with_extension("partial");
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(&partial)
        .with_context(|| format!("writing {}", partial.display()))?;
    file.write_all(contents)?;
    file.sync_all()?;
    fs::rename(&partial, path).with_context(|| format!("writing {}", path.display()))
}

pub fn new_id() -> String {
    const LETTERS: &[u8] = b"abcdefghijkmnpqrstuvwxyz23456789";
    let mut random = rand::rng();
    (0..10)
        .map(|_| LETTERS[random.random_range(0..LETTERS.len())] as char)
        .collect()
}

pub fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |since| since.as_secs() as i64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_machine_reads_back_as_it_was_saved() {
        let folder = tempfile::tempdir().unwrap();
        let config = Config {
            name: "blur-check".to_owned(),
            kind: Kind::Luft,
            image: Some("localhost/luft:45".to_owned()),
            disc: None,
            limits: Limits {
                memory: Memory::Capped { mb: 8192 },
                processors: Some(4),
            },
            disk_gb: 64,
            graphics: Graphics::Standard,
            fresh: true,
            origin: Origin::Agent {
                name: "Claude Code".to_owned(),
            },
            created: 1_797_000_000,
            base: Some("ab".to_owned()),
            template: Some("ab-8192m-4c".to_owned()),
            pristine: true,
            account: None,
            snapshots: vec![Snapshot {
                id: "s1".to_owned(),
                name: "Before update".to_owned(),
                created: 1_797_000_100,
                memory: true,
            }],
            installing: false,
            token: None,
            seamless: false,
        };
        config.save(folder.path()).unwrap();
        assert_eq!(Config::load(folder.path()).unwrap(), config);
    }
}
