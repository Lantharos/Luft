//! What administrators added outside the homes: what of it moves to the encrypted volume, and
//! what the new system has no use for.

mod folders;
pub(super) mod left_out;
mod services;

use std::collections::BTreeSet;
use std::fs;
use std::io::{self, ErrorKind};
use std::os::fd::{AsRawFd, OwnedFd};
use std::path::{Path, PathBuf};

use anyhow::Result;
use rustix::fs::CWD;
use rustix::mount::{OpenTreeFlags, open_tree};

pub(super) const VAR: &str = "state/os/default/var";
const FOOTPRINT: &str = "lib/luft/system-packages/footprint.json";

/// The running system's own files, without what's mounted or merged over them.
struct Image(OwnedFd);

impl Image {
    fn open() -> Result<Self> {
        let flags = OpenTreeFlags::OPEN_TREE_CLONE | OpenTreeFlags::OPEN_TREE_CLOEXEC;
        Ok(Self(open_tree(CWD, "/", flags)?))
    }

    fn path(&self) -> PathBuf {
        format!("/proc/self/fd/{}", self.0.as_raw_fd()).into()
    }
}

/// What's in a folder, by name. One that isn't there has nothing in it.
fn entries(folder: &Path) -> io::Result<Vec<PathBuf>> {
    let mut paths = match fs::read_dir(folder) {
        Err(error) if error.kind() == ErrorKind::NotFound => Vec::new(),
        entries => entries?
            .map(|entry| Ok(entry?.path()))
            .collect::<io::Result<_>>()?,
    };
    paths.sort();
    Ok(paths)
}

/// The paths that system packages brought, by the record next to them in `var`.
fn from_packages(var: &Path) -> Result<BTreeSet<PathBuf>> {
    #[derive(serde::Deserialize)]
    struct Footprint {
        paths: BTreeSet<PathBuf>,
    }
    Ok(match fs::read(var.join(FOOTPRINT)) {
        Err(error) if error.kind() == ErrorKind::NotFound => BTreeSet::new(),
        record => serde_json::from_slice::<Footprint>(&record?)?.paths,
    })
}

/// Has the new system, whose settings are in `next`, find the services and folders again that come
/// along on the encrypted volume, whose `/var` is `var`. The running system goes on as before.
pub(super) fn carry(next: &Path, var: &Path) -> Result<()> {
    let image = Image::open()?;
    services::carry(&image.path(), next, var)?;
    folders::carry(&image.path(), var)
}
