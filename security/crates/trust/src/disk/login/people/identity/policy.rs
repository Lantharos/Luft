use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::fs::{self, Permissions};
use std::io::{ErrorKind, Write};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::disk::login::boot::set_aside;

/// Where the policy comes from besides the signed image: an administrator's files, and the
/// organization this computer joined.
pub(super) const FOLDERS: [&str; 2] = [luft_policy::LOCAL, "/var/lib/luft-organization"];

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
struct Rules {
    mode: u32,
    text: String,
}

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug, Default)]
pub(super) struct PolicyFiles(BTreeMap<PathBuf, Rules>);

fn real(folder: &Path) -> bool {
    folder.canonicalize().is_ok_and(|real| real == folder)
}

fn restore_folder(folder: &Path) -> Result<()> {
    if real(folder) {
        return Ok(());
    }
    for level in [folder.parent(), Some(folder)].into_iter().flatten() {
        match level.symlink_metadata() {
            Ok(info) if !info.is_dir() => set_aside(level)?,
            Err(error) if error.kind() != ErrorKind::NotFound => return Err(error.into()),
            _ => {}
        }
    }
    Ok(fs::create_dir_all(folder)?)
}

impl PolicyFiles {
    pub(super) fn current() -> Result<Self> {
        let mut files = BTreeMap::new();
        for folder in FOLDERS.map(Path::new).into_iter().filter(|path| real(path)) {
            for entry in fs::read_dir(folder)? {
                let entry = entry?;
                let path = entry.path();
                if path.extension() != Some(OsStr::new("toml")) {
                    continue;
                }
                let rules = if entry.file_type()?.is_file() {
                    Rules {
                        mode: entry.metadata()?.permissions().mode() & 0o777,
                        text: String::from_utf8_lossy(&fs::read(&path)?).into_owned(),
                    }
                } else {
                    Rules {
                        mode: 0,
                        text: String::new(),
                    }
                };
                files.insert(path, rules);
            }
        }
        Ok(Self(files))
    }

    pub(super) fn replace(&self, current: &Self) -> Result<()> {
        if self == current {
            return Ok(());
        }
        eprintln!("Undoing changes made to the policy while storage was locked");
        for path in current.0.keys() {
            if self.0.get(path) != current.0.get(path) {
                set_aside(path)?;
            }
        }
        for (path, rules) in &self.0 {
            if current.0.get(path) == Some(rules) {
                continue;
            }
            let folder = path.parent().unwrap_or(path);
            restore_folder(folder)?;
            let mut file = tempfile::NamedTempFile::new_in(folder)?;
            file.write_all(rules.text.as_bytes())?;
            file.as_file()
                .set_permissions(Permissions::from_mode(rules.mode))?;
            file.as_file().sync_all()?;
            file.persist(path)?;
        }
        Ok(())
    }
}
