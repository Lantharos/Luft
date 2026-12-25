mod databases;
mod restore;

pub use databases::follow;
pub(super) use databases::{keep, record, settle};

use std::fs;
use std::path::Path;

use anyhow::{Result, ensure};

use super::{Account, PRIVATE, private_dir};
use crate::system::host::uuid;
use databases::Databases;
use restore::rows;

pub(super) fn visit(directory: &Path, mut receive: impl FnMut(Account)) -> Result<()> {
    private_dir(directory)?;
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let name = entry.file_name();
        let Some(id) = name.to_str().filter(|id| uuid::is_uuid(id)) else {
            continue;
        };
        ensure!(entry.file_type()?.is_file(), "Invalid account record");
        let account: Account = serde_json::from_slice(&fs::read(entry.path())?)?;
        ensure!(account.id == id, "Mismatched account identifier");
        receive(account);
    }
    Ok(())
}

pub(super) fn exists(user: &str) -> Result<bool> {
    let current = Databases::current()?;
    Ok(rows(&current.passwd, 7).any(|row| row.name() == user))
}

pub(super) fn group_exists(gid: u32) -> Result<bool> {
    let current = Databases::current()?;
    Ok(rows(&current.group, 4).any(|row| row.id() == Some(gid)))
}

impl Account {
    pub(super) fn administrator(&self) -> Result<bool> {
        self.verify()?;
        let current = Databases::current()?;
        Ok(rows(&current.group, 4)
            .any(|row| row.name() == "wheel" && row.members().any(|member| member == self.user)))
    }

    pub(super) fn saved(id: &str) -> Result<Self> {
        Ok(serde_json::from_slice(&fs::read(
            Path::new(PRIVATE).join(id),
        )?)?)
    }

    pub(super) fn verify(&self) -> Result<()> {
        ensure!(Self::saved(&self.id)? == *self, "Account identity changed");
        settle()?;
        let current = Databases::current()?;
        current.find(self)?;
        if current.has_password(&self.user) {
            databases::withhold_password(&self.user)?;
        }
        Ok(())
    }
}
