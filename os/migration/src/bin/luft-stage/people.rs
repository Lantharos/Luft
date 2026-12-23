use std::collections::BTreeMap;
use std::fs;
use std::io::Write;
use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_sign_in_wire::{GATE, Preparation};

use super::sign_in::ROOT;

pub(super) fn confirmed() -> Result<BTreeMap<String, [u8; 32]>> {
    let mut people = BTreeMap::new();
    for entry in fs::read_dir(Path::new(ROOT).join("state/os/default/var/home"))? {
        let entry = entry?;
        let name = entry
            .file_name()
            .into_string()
            .ok()
            .context("Invalid account")?;
        ensure!(
            entry.file_type()?.is_dir() && people.len() < 15,
            "Unexpected home"
        );
        let path = Path::new(GATE).join(format!("key-{name}"));
        if !path.try_exists()? {
            return Ok(BTreeMap::new());
        }
        let digest = fs::read(path)?
            .try_into()
            .ok()
            .context("Invalid personal key record")?;
        ensure!(
            !people.values().any(|key| key == &digest),
            "Duplicate personal key"
        );
        people.insert(name, digest);
    }
    Ok(people)
}

pub(super) fn register(user: &str, key: Option<[u8; 32]>) -> Result<Preparation> {
    let gate = Path::new(GATE);
    let lock = fs::File::open(gate)?;
    lock.try_lock()?;
    ensure!(
        !user.is_empty()
            && !user.starts_with(['.', '-'])
            && user
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b)),
        "Invalid account"
    );
    ensure!(
        Path::new(ROOT)
            .join("state/os/default/var/home")
            .join(user)
            .symlink_metadata()?
            .is_dir(),
        "Missing home"
    );
    let path = gate.join(format!("key-{user}"));
    if let Some(hash) = key {
        let mut temp = tempfile::NamedTempFile::new_in(gate)?;
        temp.write_all(&hash)?;
        temp.persist_noclobber(&path)?;
    } else if !path.try_exists()? {
        return Ok(Preparation::Personal);
    }
    Ok(if confirmed()?.is_empty() {
        Preparation::Waiting
    } else {
        Preparation::Enrolled
    })
}
