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
use manifest::Build;
use requested::Requested;
use sources::Sources;

pub const NAME: &str = "luft-system-packages";
pub const IMAGE: &str = "luft-system-packages.raw";
pub const STATE: &str = "/var/lib/luft/system-packages";
const MANIFEST: &str = "build.json";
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

pub fn builds() -> PathBuf {
    state("builds")
}

pub fn lock() -> PathBuf {
    state(LOCK)
}

pub fn folder(digest: &str, suffix: &str) -> PathBuf {
    builds().join(format!("{digest}{suffix}"))
}

pub struct Lock {
    _held: File,
}

impl Lock {
    pub fn take() -> Result<Self> {
        fs::create_dir_all(builds()).context("Making the folder for system packages")?;
        let file = File::create(lock()).context("Opening the system packages' lock")?;
        file.lock()
            .context("Waiting for other work on system packages")?;
        Ok(Self { _held: file })
    }

    /// The lock, unless other work on system packages holds it.
    pub fn try_take() -> Result<Option<Self>> {
        fs::create_dir_all(builds()).context("Making the folder for system packages")?;
        let file = File::create(lock()).context("Opening the system packages' lock")?;
        match file.try_lock() {
            Ok(()) => Ok(Some(Self { _held: file })),
            Err(TryLockError::WouldBlock) => Ok(None),
            Err(TryLockError::Error(error)) => {
                Err(error).context("Taking the system packages' lock")
            }
        }
    }
}

pub fn load(folder: &Path) -> Option<Build> {
    Build::load(&folder.join(MANIFEST)).ok()
}

/// The folder of the build made for `digest`, when it was made for the packages and sources
/// there are now.
pub fn current_for(digest: &str, requested: &Requested, sources: &Sources) -> Option<PathBuf> {
    let folder = folder(digest, "");
    let build = load(&folder)?;
    (build.requested == *requested && sources.cover(&build) && folder.join(IMAGE).exists())
        .then_some(folder)
}

pub fn save(build: &Build, folder: &Path) -> Result<()> {
    build.save(&folder.join(MANIFEST))
}

pub fn remove_folder(path: &Path) -> Result<()> {
    match fs::remove_dir_all(path) {
        Err(error) if error.kind() != ErrorKind::NotFound => {
            Err(error).with_context(|| format!("Removing {}", path.display()))
        }
        _ => Ok(()),
    }
}

/// Puts the build made in the `.new` folder of `digest` in place, keeping the one it replaces
/// as `.old` until the new one is in use.
pub fn swap_in(digest: &str) -> Result<()> {
    let (new, current, previous) = (
        folder(digest, ".new"),
        folder(digest, ""),
        folder(digest, ".old"),
    );
    File::open(&new)?.sync_all()?;
    remove_folder(&previous)?;
    if current.exists() {
        fs::rename(&current, &previous)?;
    }
    fs::rename(new, &current).context("Putting the new build in place")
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

pub fn save_requested(requested: &Requested) -> Result<()> {
    requested::save(&state(REQUESTED), requested)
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
