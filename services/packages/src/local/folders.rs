use std::collections::BTreeSet;
use std::ffi::OsStr;
use std::fs;
use std::io::ErrorKind;
use std::os::unix::ffi::OsStrExt;
use std::path::{Component, Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};
use luft_storage::KEPT_FOLDERS;

use super::services;
use crate::activation::folders::{
    Service, attach, encrypted, free_of_links, hold_back, is_folder, make_parents,
};
use crate::activation::mounts;
use crate::state::footprint::remove;
use crate::state::manifest::Build;
use crate::store::{flush, space::Space};
use luft_command::{all, run, text};

fn in_var(path: &Path) -> bool {
    path.starts_with("/var")
        && path.components().count() > 2
        && path
            .components()
            .all(|part| matches!(part, Component::RootDir | Component::Normal(_)))
}

/// The folders someone listed, one per line.
fn listed(text: &[u8]) -> BTreeSet<PathBuf> {
    text.split(|&byte| byte == b'\n')
        .map(|line| PathBuf::from(OsStr::from_bytes(line.trim_ascii())))
        .filter(|path| in_var(path))
        .collect()
}

fn filled(folder: &Path) -> bool {
    fs::read_dir(folder).is_ok_and(|mut entries| entries.next().is_some())
}

fn read(file: &Path) -> Result<Service> {
    let unit = file.file_name().context("Units have names")?;
    Ok(Service::read(
        &unit.to_string_lossy(),
        None,
        &fs::read(file)?,
    ))
}

/// Where a service keeps its data: in the folders systemd makes for it, and in those named after
/// it that it has made itself.
fn of_service(service: &Service) -> impl Iterator<Item = PathBuf> {
    let named = service.named.iter().map(PathBuf::from);
    service
        .made()
        .chain(named.filter(|path| filled(path) || encrypted(path).is_dir()))
        .filter(|path| in_var(path))
}

/// Moves what a service stored before its folder was kept on the encrypted volume over there.
/// The original has another name by the time the copy has its own, so a start that was cut short is
/// finished by the next one.
fn take_over(path: &Path) -> Result<()> {
    let target = encrypted(path);
    let original = path.with_added_extension("moving");
    if target.exists() {
        delete_original(&original);
        return Ok(());
    }
    if is_folder(&original) {
        fs::rename(&original, path)?;
    }
    if !filled(path) {
        return Ok(());
    }
    let size = text(
        Command::new("du")
            .args(["--summarize", "--block-size=1"])
            .arg(path),
    )?;
    Space::now(false)?.check(
        size.split_whitespace()
            .next()
            .and_then(|size| size.parse().ok())
            .context("Measuring the folder")?,
    )?;
    let partial = target.with_added_extension("new");
    remove(&partial)?;
    run(Command::new("cp").arg("--archive").arg(path).arg(&partial))?;
    flush()?;
    fs::rename(path, &original)?;
    fs::File::open(path.parent().context("Folders are in /var")?)?.sync_all()?;
    fs::rename(&partial, &target)?;
    flush()?;
    delete_original(&original);
    Ok(())
}

fn delete_original(original: &Path) {
    if let Err(error) = remove(original) {
        eprintln!(
            "Some of {} stays behind unencrypted: {error:#}",
            original.display()
        );
    }
}

/// Keeps what these services store in `/var` on the encrypted volume. What `packages` store is
/// already there.
pub fn keep(packages: Option<&Build>) -> Result<()> {
    let mut results = Vec::new();
    let mut folders = match fs::read(KEPT_FOLDERS) {
        Ok(text) => listed(&text),
        Err(error) => {
            if error.kind() != ErrorKind::NotFound {
                results.push(Err(error).with_context(|| format!("Reading {KEPT_FOLDERS}")));
            }
            BTreeSet::new()
        }
    };
    let mut services = Vec::new();
    for file in services::files()? {
        match read(&file).with_context(|| format!("Reading {}", file.display())) {
            Ok(service) => services.push(service),
            Err(error) => results.push(Err(error)),
        }
    }
    folders.extend(services.iter().flat_map(of_service));
    if let Some(build) = packages {
        folders.retain(|path| {
            path.to_str()
                .is_none_or(|path| !build.declared.paths.contains(path))
        });
    }
    let mounted: BTreeSet<PathBuf> = mounts::all()?
        .into_iter()
        .map(|mount| mount.target)
        .collect();
    let mut attached = Vec::new();
    let mut unmounted = BTreeSet::new();
    let missing = folders
        .iter()
        .filter(|path| !mounted.iter().any(|mount| mount.starts_with(path)));
    for path in missing {
        let done = free_of_links(path).and_then(|free| {
            if free {
                make_parents(path)?;
                take_over(path)?;
                attach(path)?;
            }
            Ok(free)
        });
        match done.with_context(|| format!("Keeping {} encrypted", path.display())) {
            Ok(true) => attached.push(path),
            Ok(false) => {}
            Err(error) => {
                results.push(Err(error));
                unmounted.insert(path.clone());
            }
        }
    }
    results.push(hold_back(&services, &folders, &unmounted));
    if !attached.is_empty() {
        results.push(run(Command::new("restorecon").arg("-F").args(&attached)).map(drop));
    }
    all(results)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_folders_in_var_can_be_listed() {
        assert_eq!(
            listed(b"/var/lib/notes\n\n # comment \xe9\n/var\n/etc/notes\n/var/../etc\n/var/www\n"),
            ["/var/lib/notes", "/var/www"].map(PathBuf::from).into()
        );
    }
}
