use std::collections::BTreeSet;
use std::ffi::CString;
use std::fs;
use std::io::ErrorKind;
use std::os::unix::fs::{PermissionsExt, lchown, symlink};
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};
use luft_storage::{encrypted_homes, protected};
use rustix::mount::{MountFlags, mount};

use super::{RUNTIME, mounts, selinux};
use crate::command::{all, run, text};
use crate::state::NAME;
use crate::state::manifest::{Build, Placed};

const FACTORY: &str = "/usr/share/factory";
const WITHDRAWING: &str = "luft-system-packages-withdraw.service";
const CONTEXTS: &str = "/etc/selinux/targeted/contexts/files/file_contexts";

fn id(database: &str, name: &str) -> Result<u32> {
    let entry = text(Command::new("getent").args([database, name]))?;
    entry
        .split(':')
        .nth(2)
        .and_then(|id| id.trim().parse().ok())
        .with_context(|| format!("Looking up {name}"))
}

/// Gives `path` the owner and mode the package has it with.
pub fn own(path: &Path, entry: &Placed) -> Result<()> {
    lchown(
        path,
        Some(id("passwd", &entry.user)?),
        Some(id("group", &entry.group)?),
    )?;
    if !path.symlink_metadata()?.is_symlink() {
        fs::set_permissions(path, fs::Permissions::from_mode(entry.mode & 0o7777))?;
    }
    Ok(())
}

/// Copies a file or folder of the packages to `target`, unless something is there.
fn copy(entry: &Placed, target: &Path) -> Result<bool> {
    if fs::symlink_metadata(target).is_ok() {
        return Ok(false);
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)?;
    }
    let source = Path::new(FACTORY).join(entry.path.trim_start_matches('/'));
    let metadata =
        fs::symlink_metadata(&source).with_context(|| format!("Reading {}", source.display()))?;
    if metadata.is_symlink() {
        symlink(fs::read_link(&source)?, target)?;
    } else if metadata.is_dir() {
        fs::create_dir(target)?;
    } else {
        fs::copy(&source, target)?;
    }
    own(target, entry)?;
    Ok(true)
}

/// Where a path of a package really is, such as `/etc/init.d`'s files in `/etc/rc.d/init.d`.
fn located(path: &str) -> PathBuf {
    let path = Path::new(path);
    path.parent()
        .and_then(|parent| parent.canonicalize().ok())
        .zip(path.file_name())
        .map_or_else(|| path.to_owned(), |(parent, name)| parent.join(name))
}

/// Copies the configuration and state folders the packages bring into /etc and /var where they
/// aren't yet, like a package manager installing them would. What belongs in a folder of /etc
/// that only the signed image decides about is shown on top of that folder instead.
pub fn place(build: &Build) -> Result<()> {
    let mut results = vec![withdraw()];
    let mut placed = Vec::new();
    let mut covering = Vec::new();
    for entry in &build.placed {
        let path = located(&entry.path);
        if encrypted_homes()
            && let Some(name) = protected(&path)
        {
            covering.push((name, path, entry));
            continue;
        }
        match copy(entry, &path).with_context(|| format!("Adding {}", entry.path)) {
            Ok(true) => placed.push(path),
            Ok(false) => {}
            Err(error) => results.push(Err(error)),
        }
    }
    if !placed.is_empty() {
        results.push(run(Command::new("restorecon").arg("-F").args(&placed)).map(drop));
    }
    if !covering.is_empty() {
        results.push(cover(&covering));
    }
    all(results)
}

fn staged(path: &Path) -> PathBuf {
    let inside = path.strip_prefix("/").unwrap_or(path);
    Path::new(RUNTIME).join(inside)
}

fn cover(covering: &[(&str, PathBuf, &Placed)]) -> Result<()> {
    let root = staged(Path::new("/etc"));
    let mut results = Vec::new();
    let mut names = BTreeSet::new();
    for (name, path, entry) in covering {
        if *name == "pki/tls" {
            eprintln!("Leaving out {}, which only Luft may set", path.display());
            continue;
        }
        match copy(entry, &staged(path)).with_context(|| format!("Adding {}", entry.path)) {
            Ok(_) => drop(names.insert(*name)),
            Err(error) => results.push(Err(error)),
        }
    }
    if names.is_empty() {
        return all(results);
    }
    if selinux::active() {
        let labelled = run(Command::new("setfiles")
            .args(["-F", "-r", RUNTIME, CONTEXTS])
            .arg(&root));
        results.push(labelled.map(drop));
    }
    results.extend(names.into_iter().map(show));
    results
        .push(run(Command::new("systemctl").args(["start", "--no-block", WITHDRAWING])).map(drop));
    all(results)
}

fn show(name: &str) -> Result<()> {
    let target = Path::new("/etc").join(name);
    let ours = staged(&target);
    let folder = ours.symlink_metadata()?.is_dir();
    match target.metadata() {
        Ok(there) if !folder && there.len() > 0 => return Ok(()),
        Ok(_) => {}
        Err(error) if error.kind() != ErrorKind::NotFound => return Err(error.into()),
        Err(_) if folder => fs::create_dir(&target)?,
        Err(_) => drop(fs::File::create_new(&target)?),
    }
    if !folder {
        return mounts::cover(&ours, &target);
    }
    let inside = mounts::Inside::of(&target)?;
    let layers = CString::new(format!("lowerdir={}:{}", target.display(), ours.display()))?;
    let flags = MountFlags::RDONLY | MountFlags::NOSUID | MountFlags::NODEV;
    mount(NAME, &target, "overlay", flags, layers.as_c_str())
        .with_context(|| format!("Showing the packages' files in {}", target.display()))?;
    inside.keep()
}

/// Takes what [`place`] shows on top of /etc away again, with the empty folders and files that
/// were made to show it on.
pub fn withdraw() -> Result<()> {
    if !encrypted_homes() {
        return Ok(());
    }
    let root = staged(Path::new("/etc"));
    let ours = Path::new("/").join(root.strip_prefix("/run")?);
    let mut results = Vec::new();
    for mount in mounts::all()?.into_iter().rev() {
        let shown =
            (mount.kind == "overlay" && mount.source == NAME) || mount.root.starts_with(&ours);
        if !shown || !mount.target.starts_with("/etc") {
            continue;
        }
        results.push(mounts::detach(&mount.target));
        if fs::remove_dir(&mount.target).is_err()
            && mount
                .target
                .metadata()
                .is_ok_and(|there| there.is_file() && there.len() == 0)
        {
            let _ = fs::remove_file(&mount.target);
        }
    }
    match fs::remove_dir_all(&root) {
        Err(error) if error.kind() != ErrorKind::NotFound => results.push(Err(error.into())),
        _ => {}
    }
    all(results)
}
