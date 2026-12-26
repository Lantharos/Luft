use std::collections::BTreeSet;
use std::fs;
use std::io::ErrorKind;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Component, Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result, ensure};
use luft_storage::KEPT_FOLDERS;

use super::services;
use crate::activation::folders::{DYNAMIC, Service, attach, dynamic, encrypted};
use crate::activation::mounts;
use crate::build::declared;
use crate::state::footprint::remove;
use crate::state::manifest::{Build, Declared};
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
fn listed(text: &str) -> BTreeSet<PathBuf> {
    text.lines()
        .map(|line| PathBuf::from(line.trim()))
        .filter(|path| in_var(path))
        .collect()
}

fn filled(folder: &Path) -> bool {
    fs::read_dir(folder).is_ok_and(|mut entries| entries.next().is_some())
}

/// Where the service in a unit file keeps its data: in the folders systemd makes for it, and in
/// those named after it that it has made itself.
fn of_service(file: &Path) -> Result<BTreeSet<PathBuf>> {
    let service = Service::read(&fs::read_to_string(file)?);
    if service.dynamic {
        return Ok(service
            .folders
            .iter()
            .filter_map(|path| dynamic(path))
            .collect());
    }
    let mut named = Declared::default();
    declared::conventional(file.file_name().and_then(|name| name.to_str()), &mut named);
    let made = named.paths.into_iter().map(PathBuf::from);
    Ok(service
        .folders
        .into_iter()
        .map(PathBuf::from)
        .chain(made.filter(|path| filled(path) || encrypted(path).is_dir()))
        .filter(|path| in_var(path))
        .collect())
}

/// Makes the folders that `path` is in, here and on the encrypted volume. Only systemd may look
/// into the one with the data of services that run as a user of their own each time.
fn make_parents(path: &Path) -> Result<()> {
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

/// Moves what a service stored before its folder was kept on the encrypted volume over there. A
/// link on the public partition could lead anywhere, so only a real folder counts. The original has
/// another name by the time the copy has its own, so a start that was cut short is finished by the
/// next one.
fn take_over(path: &Path) -> Result<()> {
    let target = encrypted(path);
    let original = path.with_added_extension("moving");
    if target.exists() {
        delete_original(&original);
        return Ok(());
    }
    if original.exists() {
        fs::rename(&original, path)?;
    }
    if !filled(path) {
        return Ok(());
    }
    ensure!(path.canonicalize()? == path, "It's behind a link");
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
    let mut folders = match fs::read_to_string(KEPT_FOLDERS) {
        Err(error) if error.kind() == ErrorKind::NotFound => BTreeSet::new(),
        text => listed(&text?),
    };
    for file in services::files()? {
        match of_service(&file).with_context(|| format!("Reading {}", file.display())) {
            Ok(mut found) => folders.append(&mut found),
            Err(error) => results.push(Err(error)),
        }
    }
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
    folders.retain(|path| !mounted.iter().any(|mount| mount.starts_with(path)));
    for path in folders {
        let kept = make_parents(&path)
            .and_then(|()| take_over(&path))
            .and_then(|()| attach(&path));
        match kept.with_context(|| format!("Keeping {} encrypted", path.display())) {
            Ok(()) => attached.push(path),
            Err(error) => results.push(Err(error)),
        }
    }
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
            listed("/var/lib/notes\n\n # comment\n/var\n/etc/notes\n/var/../etc\n/var/www\n"),
            ["/var/lib/notes", "/var/www"].map(PathBuf::from).into()
        );
    }
}
