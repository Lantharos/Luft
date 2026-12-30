//! Folders locked as vaults: `Name.vault` holds the encrypted files in `data`
//! and their gocryptfs password in `unlock.age`, locked like any file. An
//! unlocked vault shows its files at `Name`, beside it.

mod gocryptfs;
mod tree;

use std::collections::HashSet;
use std::fs::{self, DirBuilder};
use std::io;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};
use std::time::Duration;

use age::Identity;
use base64::Engine;
use base64::prelude::BASE64_STANDARD as BASE64;
use luft_i18n::t;
use zeroize::Zeroizing;

use super::files::{self, failed};
use super::lock::{Lock, Ways, seeds};
use super::private;
use super::unlocking::Opener;
use crate::files::operations::Progress;
use crate::l10n::L10N;
use crate::locations::drives::mount_table;

pub use tree::{Size, measure};

pub const SUFFIX: &str = "vault";
const UNLOCK: &str = "unlock.age";
const DATA: &str = "data";
const FILESYSTEM: &str = "fuse.gocryptfs";
const SCRATCH: &str = "rover-vaults";
const PRIVATE: u32 = 0o700;

pub fn is_vault(path: &Path) -> bool {
    path.extension()
        .is_some_and(|extension| extension == SUFFIX)
        && path.join(UNLOCK).is_file()
}

pub fn locked_name(folder: &Path) -> PathBuf {
    let mut name = folder.as_os_str().to_owned();
    name.push(".");
    name.push(SUFFIX);
    PathBuf::from(name)
}

pub fn folder_of(vault: &Path) -> PathBuf {
    vault.with_extension("")
}

/// Where unlocked vaults show their files.
pub fn open_folders() -> HashSet<PathBuf> {
    mount_table()
        .into_iter()
        .filter(|mount| mount.fs_type == FILESYSTEM)
        .map(|mount| mount.mount_point)
        .collect()
}

pub fn ways(vault: &Path) -> Result<Ways, String> {
    files::ways(&vault.join(UNLOCK))
}

/// Moves what `folder` holds into a new vault, checked by locking it, opening
/// it again and reading every file back, before the folder goes.
pub fn create(
    folder: &Path,
    lock: &Lock,
    check: &dyn Identity,
    progress: &Progress,
) -> Result<PathBuf, String> {
    if !tree::only_plain(folder).map_err(failed)? {
        return Err(t!(L10N, "rover-vault-unusual-contents"));
    }
    let vault = locked_name(folder);
    DirBuilder::new()
        .mode(PRIVATE)
        .create(&vault)
        .map_err(|error| match error.kind() {
            io::ErrorKind::AlreadyExists => t!(L10N, "rover-files-name-taken"),
            _ => failed(error),
        })?;
    let filled = fill(folder, &vault, lock, check, progress);
    if filled.is_err() {
        let _ = fs::remove_dir_all(&vault);
    }
    filled?;
    fs::remove_dir_all(folder).map_err(failed)?;
    Ok(vault)
}

fn fill(
    folder: &Path,
    vault: &Path,
    lock: &Lock,
    check: &dyn Identity,
    progress: &Progress,
) -> Result<(), String> {
    let data = vault.join(DATA);
    DirBuilder::new()
        .mode(PRIVATE)
        .create(&data)
        .map_err(failed)?;
    let password = Zeroizing::new(BASE64.encode(seeds::random::<32>()));
    gocryptfs::init(&data, password.as_bytes())?;
    files::lock_bytes(&vault.join(UNLOCK), password.as_bytes(), lock, check)?;
    with_scratch(&data, password.as_bytes(), |inside| {
        tree::copy(folder, inside, progress).map_err(failed)
    })?;
    with_scratch(&data, password.as_bytes(), |inside| {
        tree::holds_the_same(folder, inside, progress)
            .map_err(|_| t!(L10N, "rover-encryption-check-failed"))
    })
}

fn with_scratch<T>(
    data: &Path,
    password: &[u8],
    work: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    let inside = private::unique(SCRATCH).map_err(failed)?;
    let done = gocryptfs::mount(data, &inside, password, None).and_then(|()| {
        let done = work(&inside);
        gocryptfs::unmount(&inside, false).and(done)
    });
    let _ = fs::remove_dir(&inside);
    done
}

pub fn unlock_file(vault: &Path) -> PathBuf {
    vault.join(UNLOCK)
}

fn password(vault: &Path, opener: &Opener) -> Result<Zeroizing<Vec<u8>>, String> {
    files::read_locked(&unlock_file(vault), opener)
}

/// Shows the vault's files at its folder.
pub fn unlock(vault: &Path, opener: &Opener, idle: Option<Duration>) -> Result<PathBuf, String> {
    let password = password(vault, opener)?;
    let folder = folder_of(vault);
    match DirBuilder::new().mode(PRIVATE).create(&folder) {
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
            if fs::read_dir(&folder).map_err(failed)?.next().is_some() {
                return Err(t!(L10N, "rover-vault-in-the-way"));
            }
        }
        created => created.map_err(failed)?,
    }
    let mounted = gocryptfs::mount(&vault.join(DATA), &folder, &password, idle);
    if mounted.is_err() {
        let _ = fs::remove_dir(&folder);
    }
    mounted.map(|()| folder)
}

pub fn lock(folder: &Path) -> Result<(), String> {
    gocryptfs::unmount(folder, true)?;
    forget(folder);
    match fs::remove_dir(folder) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(failed(error)),
        _ => Ok(()),
    }
}

/// Takes away what Luft kept of a vault's files while it was unlocked.
pub fn forget(folder: &Path) {
    private::forget_thumbnails();
    super::hold::forget_recent(folder);
}

/// Turns a vault back into a plain folder, checked like [`create`].
pub fn decrypt(vault: &Path, opener: &Opener, progress: &Progress) -> Result<PathBuf, String> {
    let password = password(vault, opener)?;
    let folder = folder_of(vault);
    DirBuilder::new()
        .mode(PRIVATE)
        .create(&folder)
        .map_err(|error| match error.kind() {
            io::ErrorKind::AlreadyExists => t!(L10N, "rover-vault-in-the-way"),
            _ => failed(error),
        })?;
    let copied = with_scratch(&vault.join(DATA), &password, |inside| {
        tree::copy(inside, &folder, progress).map_err(failed)?;
        tree::holds_the_same(inside, &folder, progress)
            .map_err(|_| t!(L10N, "rover-encryption-check-failed"))
    });
    if copied.is_err() {
        let _ = fs::remove_dir_all(&folder);
    }
    copied?;
    fs::remove_dir_all(vault).map_err(failed)?;
    Ok(folder)
}
