mod services;

use std::collections::BTreeSet;
use std::fs::{self, File};
use std::io::ErrorKind;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result, ensure};
use luft_storage::MACHINE;
use rustix::fs::{IFlags, ioctl_getflags, ioctl_setflags};
use rustix::mount::mount_bind;

use super::{defaults, mounts};
use crate::build::declared;
use crate::state::footprint::{Footprint, declares, remove};
use crate::state::manifest::{Build, Declared};
use luft_command::{all, run};
pub use services::{Service, hold_back};

const SHARED: [&str; 5] = [
    "/var/lib",
    "/var/cache",
    "/var/log",
    "/var/spool",
    "/var/opt",
];
const FOLDER_LINES: [char; 5] = ['d', 'D', 'v', 'q', 'Q'];
const DYNAMIC: &str = "private";

/// Whether a path is below one of the folders of /var that keep what services store.
fn stored(path: &str) -> bool {
    SHARED
        .iter()
        .any(|shared| Path::new(path).starts_with(shared) && path != *shared)
}

/// Where a folder of /var is on the encrypted volume.
pub fn encrypted(path: &Path) -> PathBuf {
    Path::new(MACHINE).join(path.strip_prefix("/").unwrap_or(path))
}

/// Where systemd keeps the folder of a service that runs as a user of its own each time.
pub fn dynamic(path: &str) -> Option<PathBuf> {
    SHARED.iter().find_map(|shared| {
        let name = Path::new(path).strip_prefix(shared).ok()?;
        Some(Path::new(shared).join(DYNAMIC).join(name))
    })
}

/// The services the packages bring.
fn services(build: &Build) -> Vec<Service> {
    let units = build
        .packages
        .iter()
        .flat_map(|package| package.units.iter().map(move |unit| (package, unit)));
    units
        .filter(|(_, unit)| unit.ends_with(".service"))
        .map(|(package, unit)| {
            let text = fs::read(Path::new("/usr/lib/systemd/system").join(unit));
            Service::read(unit, Some(&package.name), &text.unwrap_or_default())
        })
        .collect()
}

fn inside(folders: &BTreeSet<String>, root: &str) -> bool {
    folders
        .iter()
        .any(|folder| Path::new(folder).starts_with(root))
}

/// The folders under /var that the packages keep state in: the ones they bring, the ones
/// systemd makes for them and the ones named after the packages and services that run.
#[derive(Default)]
struct Folders {
    own: BTreeSet<String>,
    dynamic: BTreeSet<String>,
}

impl Folders {
    fn read(build: &Build, services: &[Service]) -> Self {
        let mut folders = Self::default();
        for entry in &build.placed {
            if Path::new("/usr/share/factory")
                .join(entry.path.trim_start_matches('/'))
                .is_dir()
            {
                folders.own.insert(entry.path.clone());
            }
        }
        for file in &build.tmpfiles {
            let text = fs::read_to_string(Path::new("/usr/lib/tmpfiles.d").join(file));
            for line in text.unwrap_or_default().lines() {
                if line.trim_start().starts_with(FOLDER_LINES) {
                    let mut declared = Declared::default();
                    declared::tmpfiles(line, &mut declared);
                    folders.own.append(&mut declared.paths);
                }
            }
        }
        for service in services {
            let found = if service.dynamic {
                &mut folders.dynamic
            } else {
                &mut folders.own
            };
            found.extend(service.folders.iter().chain(&service.named).cloned());
        }
        folders
    }

    /// Whether something the packages keep is `root` or in it.
    fn hold(&self, root: &str) -> bool {
        inside(&self.own, root) || encrypted(Path::new(root)).is_dir()
    }
}

fn make(path: &Path, mode: u32) -> Result<()> {
    match fs::DirBuilder::new().mode(mode).create(path) {
        Err(error) if error.kind() != ErrorKind::AlreadyExists => {
            Err(error).with_context(|| format!("Making {}", path.display()))
        }
        _ => Ok(()),
    }
}

pub fn is_folder(path: &Path) -> bool {
    path.symlink_metadata().is_ok_and(|there| there.is_dir())
}

/// Whether no link leads from `path` to somewhere else. What the encrypted volume holds was
/// mounted on a real folder while the computer ran, so a link in its place was put there from
/// outside and goes. Any other may be an administrator's and stays, with nothing made for it on
/// the encrypted volume, where the next start would take it for one from outside.
pub fn free_of_links(path: &Path) -> Result<bool> {
    let mut way: Vec<&Path> = path.ancestors().collect();
    way.reverse();
    for folder in way {
        let Ok(leads) = fs::read_link(folder) else {
            continue;
        };
        let (link, leads) = (folder.display(), leads.display());
        if !is_folder(&encrypted(folder)) {
            eprintln!(
                "{link} is a link to {leads}, so {} isn't encrypted",
                path.display()
            );
            return Ok(false);
        }
        eprintln!("Removing the link to {leads} that was put in place of {link}");
        remove_link(folder).with_context(|| format!("Removing {link}"))?;
    }
    Ok(true)
}

/// Removes a link, also from a folder that was locked with `chattr` so the link would stay.
fn remove_link(link: &Path) -> Result<()> {
    match fs::remove_file(link) {
        Err(error) if error.kind() == ErrorKind::PermissionDenied => {
            let folder = File::open(link.parent().context("Links are in a folder")?)?;
            let locks = IFlags::IMMUTABLE | IFlags::APPEND;
            ioctl_setflags(&folder, ioctl_getflags(&folder)? - locks)?;
            Ok(fs::remove_file(link)?)
        }
        removed => Ok(removed?),
    }
}

/// Makes the folders that `path` is in, here and on the encrypted volume. Only systemd may look
/// into the one with the data of services that run as a user of their own each time.
pub fn make_parents(path: &Path) -> Result<()> {
    let parent = path.parent().context("Folders are in /var")?;
    let mode = if parent.ends_with(DYNAMIC) {
        0o700
    } else {
        0o755
    };
    for folder in [parent.to_owned(), encrypted(parent)] {
        fs::DirBuilder::new()
            .recursive(true)
            .mode(mode)
            .create(folder)?;
    }
    Ok(())
}

/// Keeps `path` on the encrypted volume, where it's made unless it's there.
pub fn attach(path: &Path) -> Result<()> {
    let source = encrypted(path);
    make(&source, 0o711)?;
    ensure!(
        source.symlink_metadata()?.is_dir(),
        "{} isn't a folder",
        source.display()
    );
    make(path, 0o700)?;
    ensure!(
        path.symlink_metadata()?.is_dir(),
        "{} isn't a folder",
        path.display()
    );
    mount_bind(&source, path).with_context(|| format!("Mounting {}", path.display()))
}

/// Gives a folder the packages bring its owner, when it's made on the encrypted volume.
fn make_own(path: &Path, build: &Build) -> Result<()> {
    let source = encrypted(path);
    let entry = build
        .placed
        .iter()
        .find(|entry| Path::new(&entry.path) == path);
    if let Some(entry) = entry
        && fs::symlink_metadata(&source).is_err()
    {
        make(&source, 0o711)?;
        defaults::own(&source, entry)?;
    }
    Ok(())
}

/// Keeps what the packages store in /var on the encrypted volume. While the computer starts, the
/// packages are used even when that fails, so services without their folders are held back.
pub fn keep_private(build: &Build, footprint: &Footprint, starting: bool) -> Result<()> {
    let mounted: BTreeSet<PathBuf> = mounts::all()?
        .into_iter()
        .map(|mount| mount.target)
        .collect();
    let services = services(build);
    let folders = Folders::read(build, &services);
    let mut results = Vec::new();
    let mut attached = Vec::new();
    let mut kept = BTreeSet::new();
    let mut unmounted = BTreeSet::new();
    for root in footprint.paths() {
        if !stored(root) || !declares(&build.declared, root) {
            continue;
        }
        let path = if inside(&folders.dynamic, root) {
            let Some(path) = dynamic(root) else { continue };
            path
        } else if folders.hold(root) {
            root.into()
        } else {
            continue;
        };
        kept.insert(path.clone());
        if mounted.contains(&path) {
            continue;
        }
        let done = free_of_links(&path).and_then(|free| {
            if free {
                make_parents(&path)?;
                make_own(&path, build)?;
                attach(&path)?;
            }
            Ok(free)
        });
        match done.with_context(|| format!("Keeping {} encrypted", path.display())) {
            Ok(true) => attached.push(path),
            Ok(false) => {}
            Err(error) => {
                results.push(Err(error));
                unmounted.insert(path);
            }
        }
    }
    if starting {
        results.push(hold_back(&services, &kept, &unmounted));
    }
    if !attached.is_empty() {
        results.push(run(Command::new("restorecon").arg("-F").args(&attached)).map(drop));
    }
    all(results)
}

/// Holds back the services with folders on the encrypted volume, when nothing says which of them
/// to mount.
pub fn hold_back_all(build: &Build) -> Result<()> {
    let services = services(build);
    let folders = Folders::read(build, &services);
    let unmounted = folders
        .own
        .iter()
        .map(PathBuf::from)
        .chain(folders.dynamic.iter().filter_map(|path| dynamic(path)))
        .filter(|path| stored(&path.to_string_lossy()) && encrypted(path).is_dir())
        .collect();
    hold_back(&services, &unmounted, &unmounted)
}

/// Deletes what's stored on the encrypted volume for a path of a package that leaves.
pub fn forget(path: &str) -> Result<()> {
    if !stored(path) {
        return Ok(());
    }
    for path in [Some(PathBuf::from(path)), dynamic(path)]
        .into_iter()
        .flatten()
    {
        let source = encrypted(&path);
        if fs::symlink_metadata(&source).is_err() {
            continue;
        }
        if mounts::all()?.iter().any(|mount| mount.target == path) {
            mounts::detach(&path)?;
            remove(&path)?;
        }
        remove(&source)?;
    }
    Ok(())
}
