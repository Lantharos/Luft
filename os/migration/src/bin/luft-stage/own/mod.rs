//! What administrators added outside the homes: what of it moves to the encrypted volume, and
//! what the new system has no use for.

mod folders;
pub(super) mod left_out;
mod services;

use std::collections::BTreeSet;
use std::fs::{self, File, Permissions};
use std::io::{self, ErrorKind, Write};
use std::os::fd::{AsRawFd, OwnedFd};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use rustix::fs::CWD;
use rustix::mount::{
    FsMountFlags, FsOpenFlags, MountAttrFlags, OpenTreeFlags, fsconfig_create, fsconfig_set_flag,
    fsconfig_set_string, fsmount, fsopen, open_tree,
};

const VAR: &str = "state/os/default/var";
const BROUGHT: &str = ".luft-stage-brought-along";
/// What a file someone already had in `/usr/local` ends with, once one from `/etc` is in its place.
const REPLACED: &str = "before-upgrade";
const FOOTPRINT: &str = "lib/luft/system-packages/footprint.json";
const BUILDS: &str = "lib/luft/system-packages/builds";
const PACKAGES: &str = "luft-system-packages.raw";

/// Files that are only looked at: the running system's own, without what's mounted or merged over
/// them, or those of a build of its system packages.
struct Image(OwnedFd);

impl Image {
    fn open() -> Result<Self> {
        let flags = OpenTreeFlags::OPEN_TREE_CLONE | OpenTreeFlags::OPEN_TREE_CLOEXEC;
        Ok(Self(open_tree(CWD, "/", flags)?))
    }

    fn packages(file: &Path) -> Result<Self> {
        let packages = fsopen("erofs", FsOpenFlags::FSOPEN_CLOEXEC)?;
        fsconfig_set_string(&packages, "source", file)?;
        fsconfig_set_flag(&packages, "ro")?;
        fsconfig_create(&packages)?;
        let attributes = MountAttrFlags::MOUNT_ATTR_RDONLY
            | MountAttrFlags::MOUNT_ATTR_NOSUID
            | MountAttrFlags::MOUNT_ATTR_NODEV
            | MountAttrFlags::MOUNT_ATTR_NOEXEC;
        let flags = FsMountFlags::FSMOUNT_CLOEXEC;
        Ok(Self(fsmount(&packages, flags, attributes)?))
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

/// The system packages the computer had, which aren't merged while an upgrade is prepared. One that
/// can't be read only leaves more for the list of what stays behind.
fn package_builds(var: &Path) -> Result<Vec<Image>> {
    let mut builds = Vec::new();
    for build in entries(&var.join(BUILDS))? {
        let image = build.join(PACKAGES);
        if build.extension().is_some() || !image.is_file() {
            continue;
        }
        match Image::packages(&image) {
            Ok(image) => builds.push(image),
            Err(error) => eprintln!("Cannot read {}: {error:#}", image.display()),
        }
    }
    Ok(builds)
}

/// Makes folders everyone can look into, whatever the service itself may hand out.
fn open_folder(path: &Path) -> Result<()> {
    if path.is_dir() {
        return Ok(());
    }
    open_folder(path.parent().context("Expected a folder in a folder")?)?;
    fs::create_dir(path)?;
    Ok(fs::set_permissions(path, Permissions::from_mode(0o755))?)
}

/// The files that preparing the upgrade adds to the running system's `/var`.
struct Brought {
    var: PathBuf,
    record: File,
}

impl Brought {
    fn begin(state: &Path) -> Result<Self> {
        Ok(Self {
            var: state.join(VAR),
            record: File::create_new(state.join(BROUGHT))?,
        })
    }

    fn note(&mut self, file: &Path) -> Result<()> {
        writeln!(self.record, "{}", file.display())?;
        Ok(self.record.sync_data()?)
    }

    /// Where a file below `/var` goes, once it's noted for good. One that's there is kept beside it.
    fn place(&mut self, file: &Path) -> Result<PathBuf> {
        let target = self.var.join(file);
        if target.symlink_metadata().is_ok() {
            self.note(&file.with_added_extension(REPLACED))?;
            fs::rename(&target, target.with_added_extension(REPLACED))?;
        } else {
            self.note(file)?;
            open_folder(target.parent().context("Expected a file in a folder")?)?;
        }
        Ok(target)
    }
}

/// Whether an upgrade was prepared on the volume at `state` and hasn't happened.
pub(super) fn brought(state: &Path) -> io::Result<bool> {
    state.join(BROUGHT).try_exists()
}

/// Deletes what an upgrade that didn't happen brought along, which may have been turned off or
/// deleted in the running system since, and puts back what was there before.
pub(super) fn take_back(state: &Path) -> Result<()> {
    let record = state.join(BROUGHT);
    for file in fs::read_to_string(&record)?.lines() {
        let file = state.join(VAR).join(file);
        let undone = if file.extension().is_some_and(|kind| kind == REPLACED) {
            fs::rename(&file, file.with_extension(""))
        } else {
            fs::remove_file(&file)
        };
        match undone {
            Err(error) if error.kind() != ErrorKind::NotFound => return Err(error.into()),
            _ => (),
        }
    }
    Ok(fs::remove_file(record)?)
}

/// Has the new system, whose settings are in `next`, find the services and folders again that come
/// along on the encrypted volume, which is `state`. The running system goes on as before.
pub(super) fn carry(next: &Path, state: &Path) -> Result<()> {
    if brought(state)? {
        take_back(state)?;
    }
    let image = Image::open()?;
    let mut brought = Brought::begin(state)?;
    services::carry(&image.path(), next, &mut brought)?;
    folders::carry(&image.path(), &mut brought)
}
