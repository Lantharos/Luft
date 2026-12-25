pub mod builds;
pub mod deployment;
pub mod footprint;
pub mod image;
pub mod manifest;
pub mod requested;
pub mod sources;

use std::collections::BTreeSet;
use std::fs::{self, File, TryLockError};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

use footprint::Footprint;
use requested::Requested;

pub const NAME: &str = "luft-system-packages";
pub const STATE: &str = "/var/lib/luft/system-packages";
const FOOTPRINT: &str = "footprint.json";
const REQUESTED: &str = "packages";
const SERVICES_OFF: &str = "services-off.json";
const LOCK: &str = "lock";

pub fn replace(path: &Path, contents: &[u8]) -> Result<()> {
    let partial = path.with_extension("new");
    File::create(&partial)
        .and_then(|mut file| {
            file.write_all(contents)?;
            file.sync_all()
        })
        .and_then(|()| fs::rename(&partial, path))
        .with_context(|| format!("Writing {}", path.display()))
}

pub fn state(name: &str) -> PathBuf {
    Path::new(STATE).join(name)
}

pub fn lock() -> PathBuf {
    state(LOCK)
}

pub struct Lock {
    _held: File,
}

impl Lock {
    /// Opens the lock as it is, since emptying it can take space the volume doesn't have.
    fn open() -> Result<File> {
        builds::make_private(&builds::builds())?;
        File::options()
            .write(true)
            .create(true)
            .truncate(false)
            .open(lock())
            .context("Opening the system packages' lock")
    }

    pub fn take() -> Result<Self> {
        let file = Self::open()?;
        file.lock()
            .context("Waiting for other work on system packages")?;
        Ok(Self { _held: file })
    }

    /// The lock, unless other work on system packages holds it.
    pub fn try_take() -> Result<Option<Self>> {
        let file = Self::open()?;
        match file.try_lock() {
            Ok(()) => Ok(Some(Self { _held: file })),
            Err(TryLockError::WouldBlock) => Ok(None),
            Err(TryLockError::Error(error)) => {
                Err(error).context("Taking the system packages' lock")
            }
        }
    }
}

pub fn remove_folder(path: &Path) -> Result<()> {
    match fs::remove_dir_all(path) {
        Err(error) if error.kind() != ErrorKind::NotFound => {
            Err(error).with_context(|| format!("Removing {}", path.display()))
        }
        _ => Ok(()),
    }
}

pub fn footprint() -> Result<Footprint> {
    Footprint::load(&state(FOOTPRINT))
}

pub fn save_footprint(footprint: &Footprint) -> Result<()> {
    footprint.save(&state(FOOTPRINT))
}

pub fn requested() -> Result<Requested> {
    requested::load(&state(REQUESTED))
}

/// Saves the list and makes sure it stays, since the build made for the one before can be
/// deleted after this.
pub fn save_requested(requested: &Requested) -> Result<()> {
    requested::save(&state(REQUESTED), requested)?;
    File::open(STATE)?
        .sync_all()
        .context("Keeping the list of system packages")
}

/// The services of system packages someone turned off, which nothing starts by itself.
pub fn services_off() -> Result<BTreeSet<String>> {
    let path = state(SERVICES_OFF);
    match fs::read(&path) {
        Ok(text) => Ok(serde_json::from_slice(&text)?),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(BTreeSet::new()),
        Err(error) => Err(error).with_context(|| format!("Reading {}", path.display())),
    }
}

pub fn save_services_off(units: &BTreeSet<String>) -> Result<()> {
    replace(&state(SERVICES_OFF), &serde_json::to_vec(units)?)
}
