use std::collections::BTreeMap;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

use super::super::{CACHE, accounts};
use crate::state::manifest::Build;
use crate::state::requested::Requested;
use crate::state::sources::Sources;
use crate::state::{self, builds, remove_folder};

const STAMP: &str = "stamp.json";
const LAYERS: &str = "layers";
const DEEPEST: usize = 7;

fn folder() -> PathBuf {
    Path::new(CACHE).join("kept")
}

/// What a kept root was made from: the system it was built on, its packages, the users and
/// groups they made, how many layers that took and the sources it saw, so a build only goes on
/// from it when nothing it can't tell changed.
#[derive(Serialize, Deserialize, PartialEq, Eq)]
struct Stamp {
    digest: String,
    packages: BTreeMap<String, String>,
    accounts: String,
    layers: usize,
    repositories: Vec<String>,
    files: BTreeMap<String, (u64, i64)>,
}

impl Stamp {
    fn of(digest: &str, build: &Build, accounts: &str, layers: usize, sources: &Sources) -> Self {
        Self {
            digest: digest.to_owned(),
            packages: build
                .packages
                .iter()
                .map(|package| (package.name.clone(), package.version.clone()))
                .collect(),
            accounts: accounts.to_owned(),
            layers,
            repositories: sources.repositories.clone(),
            files: sources
                .files
                .iter()
                .filter_map(|(name, path)| {
                    let metadata = fs::metadata(path).ok()?;
                    Some((name.clone(), (metadata.len(), metadata.mtime())))
                })
                .collect(),
        }
    }
}

/// The build root of the running system's last build, as the layers installing its packages
/// left over the system, oldest first, with the build it made. A change that only adds
/// packages installs them over it instead of installing everything again.
pub struct Kept {
    pub layers: Vec<PathBuf>,
    pub build: Build,
    pub accounts: String,
}

fn layers() -> Vec<PathBuf> {
    let mut found: Vec<(usize, PathBuf)> = fs::read_dir(folder().join(LAYERS))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| Some((entry.file_name().to_str()?.parse().ok()?, entry.path())))
        .collect();
    found.sort();
    found.into_iter().map(|(_, path)| path).collect()
}

/// The kept root to build `requested` for `digest` on, when the build in place for it is the
/// one the root made, the change only adds packages, and the computer has the users and groups
/// that build made with the IDs its files have.
pub fn usable(digest: &str, requested: &Requested, sources: &Sources) -> Option<Kept> {
    let stamp: Stamp = serde_json::from_slice(&fs::read(folder().join(STAMP)).ok()?).ok()?;
    let build = builds::load(&builds::folder(digest, ""))?;
    let layers = layers();
    let usable = stamp == Stamp::of(digest, &build, &stamp.accounts, layers.len(), sources)
        && build.requested.is_subset(requested)
        && accounts::agree(&stamp.accounts)
        && !layers.is_empty();
    usable.then_some(Kept {
        layers,
        build,
        accounts: stamp.accounts,
    })
}

/// Keeps `upper`, what this build installed over `kept`'s layers or over the system alone, as
/// the root the next change builds on, unless that would be on too many layers. Says where it
/// is from then on.
pub fn keep(
    digest: &str,
    upper: &Path,
    kept: Option<&Kept>,
    build: &Build,
    accounts: &str,
    sources: &Sources,
) -> Result<Option<PathBuf>> {
    let at = folder();
    if kept.is_some() {
        match fs::remove_file(at.join(STAMP)) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(error.into()),
            _ => {}
        }
    } else {
        remove_folder(&at)?;
    }
    let depth = layers().len();
    if depth == DEEPEST {
        return remove_folder(&at).map(|()| None);
    }
    let into = at.join(LAYERS).join(depth.to_string());
    fs::create_dir_all(at.join(LAYERS))?;
    fs::rename(upper, &into).context("Keeping the build root")?;
    state::replace(
        &at.join(STAMP),
        &serde_json::to_vec(&Stamp::of(digest, build, accounts, depth + 1, sources))?,
    )?;
    Ok(Some(into))
}

/// Gives the kept root's space back, which only makes the next change take longer.
pub fn forget() -> Result<()> {
    remove_folder(&folder())
}

/// Forgets the kept root, when it was made for a system that's no longer running.
pub fn prune(booted: Option<&str>) -> Result<()> {
    let stamp: Option<Stamp> = fs::read(folder().join(STAMP))
        .ok()
        .and_then(|text| serde_json::from_slice(&text).ok());
    match stamp {
        Some(stamp) if Some(stamp.digest.as_str()) == booted => Ok(()),
        _ => forget(),
    }
}
