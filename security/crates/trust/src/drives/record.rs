use std::path::{Path, PathBuf};

use anyhow::{Result, ensure};
use serde::{Deserialize, Serialize};

use super::{generator, mask};
use crate::disk::login;
use crate::errors::Unsupported;
use crate::paths;
use crate::system::host::uuid;

pub const FOLDER: &str = "/var/lib/trustd/drives";
const CHANGING: &str = "/run/trustd/changing";

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Change {
    Encrypt,
    Decrypt,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Record {
    pub uuid: String,
    pub partuuid: Option<String>,
    pub removable: bool,
    pub change: Option<Change>,
    #[serde(default)]
    pub paused: bool,
    #[serde(default)]
    pub auto_unlock: bool,
    pub header: Option<PathBuf>,
}

fn file(uuid: &str) -> PathBuf {
    Path::new(FOLDER).join(format!("{uuid}.json"))
}

impl Record {
    pub fn new(uuid: String, partuuid: Option<String>, removable: bool) -> Result<Self> {
        let record = Self {
            uuid,
            partuuid,
            removable,
            change: None,
            paused: false,
            auto_unlock: false,
            header: None,
        };
        ensure!(
            record.named_plainly(),
            Unsupported(
                "This drive's encryption names itself in a way Luft can't keep track of."
                    .to_owned()
            )
        );
        Ok(record)
    }

    fn named_plainly(&self) -> bool {
        uuid::is_uuid(&self.uuid) && self.partuuid.as_deref().is_none_or(uuid::is_partuuid)
    }

    pub fn load(id: &str) -> Option<Self> {
        if !uuid::is_uuid(id) || !login::stored(FOLDER) {
            return None;
        }
        let record: Self = serde_json::from_str(&std::fs::read_to_string(file(id)).ok()?).ok()?;
        (record.uuid == id && record.named_plainly()).then_some(record)
    }

    pub fn all() -> Vec<Self> {
        std::fs::read_dir(FOLDER)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|entry| {
                let name = entry.file_name().to_string_lossy().into_owned();
                Self::load(name.strip_suffix(".json")?)
            })
            .collect()
    }

    pub fn save(&self) -> Result<()> {
        ensure!(
            login::stored(FOLDER),
            Unsupported("Sign in to this computer first.".to_owned())
        );
        let before = Self::load(&self.uuid);
        paths::ensure_private(FOLDER)?;
        paths::write_private(&self.file(), serde_json::to_string(self)?.as_bytes())?;
        generator::changed(before.as_ref(), Some(self));
        self.mark()
    }

    pub fn mark(&self) -> Result<()> {
        let marker = Path::new(CHANGING).join(&self.uuid);
        if self.change.is_some() {
            paths::ensure_private(CHANGING)?;
            paths::write_private(&marker, b"")?;
        } else {
            unmark(&marker);
        }
        Ok(())
    }

    pub fn forget(&self) {
        let before = Self::load(&self.uuid);
        let _ = std::fs::remove_file(self.file());
        unmark(&Path::new(CHANGING).join(&self.uuid));
        generator::changed(before.as_ref(), None);
    }

    pub fn file(&self) -> PathBuf {
        file(&self.uuid)
    }

    pub fn mapping(&self) -> String {
        format!("luks-{}", self.uuid)
    }

    pub fn device(&self) -> PathBuf {
        match &self.partuuid {
            Some(partuuid) => Path::new("/dev/disk/by-partuuid").join(partuuid),
            None => Path::new("/dev/disk/by-uuid").join(&self.uuid),
        }
    }

    pub fn present(&self) -> bool {
        self.device().exists()
    }

    pub fn header_file(&self) -> PathBuf {
        Path::new(FOLDER).join(format!("{}.luks", self.uuid))
    }

    pub fn mask(&self) -> Result<()> {
        match &self.partuuid {
            Some(partuuid) => mask::mask(partuuid, &self.uuid),
            None => Ok(()),
        }
    }

    pub fn unmask(&self) {
        if let Some(partuuid) = &self.partuuid {
            mask::unmask(partuuid);
        }
    }

    pub fn passphrase_file(&self) -> PathBuf {
        Path::new(FOLDER).join(format!("{}.passphrase", self.uuid))
    }

    pub fn key_file(&self) -> PathBuf {
        Path::new(FOLDER).join(format!("{}.key", self.uuid))
    }

    pub fn escrow_file(&self) -> PathBuf {
        Path::new(FOLDER).join(format!("{}.recovery-key.cred", self.uuid))
    }
}

fn unmark(marker: &Path) {
    let _ = std::fs::remove_file(marker);
    let _ = std::fs::remove_dir(CHANGING);
}
