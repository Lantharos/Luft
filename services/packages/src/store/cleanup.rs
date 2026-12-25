use std::collections::HashSet;
use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};
use luft_command::text;

use super::{NEW, flush, objects};
use crate::activation::MOUNTS;
use crate::build::root::workspace;
use crate::state::builds::{IMAGE, UNFINISHED, builds, listed, make_private, retired};
use crate::state::remove_folder;

/// Builds that nothing can use: unfinished ones, and replaced ones that weren't in use since the
/// start, which would have left a folder in `mounts`.
fn unused(builds: &Path, retired: &Path, mounts: &Path) -> Result<Vec<PathBuf>> {
    let unfinished = listed(builds)?.into_iter().filter(|folder| {
        folder
            .to_str()
            .is_some_and(|name| name.ends_with(UNFINISHED))
    });
    let replaced = listed(retired)?.into_iter().filter(|folder| {
        folder
            .file_name()
            .is_some_and(|number| !mounts.join(number).exists())
    });
    Ok(unfinished.chain(replaced).collect())
}

/// The names of the objects the images in `builds` and `retired` need.
fn needed(builds: &Path, retired: &Path) -> Result<HashSet<String>> {
    let images: Vec<PathBuf> = listed(builds)?
        .into_iter()
        .chain(listed(retired)?)
        .map(|folder| folder.join(IMAGE))
        .collect();
    if images.is_empty() {
        return Ok(HashSet::new());
    }
    let names = text(Command::new("composefs-info").arg("objects").args(images))
        .context("Listing what the system packages' builds need")?;
    Ok(names.lines().map(str::to_owned).collect())
}

fn sweep(objects: &Path, needed: &HashSet<String>) -> Result<()> {
    for folder in listed(objects)? {
        if folder.file_name() == Some(OsStr::new(NEW)) {
            continue;
        }
        for object in listed(&folder)? {
            let name = object.strip_prefix(objects)?;
            if !name.to_str().is_some_and(|name| needed.contains(name)) {
                fs::remove_file(&object)
                    .with_context(|| format!("Removing {}", object.display()))?;
            }
        }
    }
    Ok(())
}

/// Deletes builds nothing can use any more, then the objects no build that's left needs. The
/// folder for new objects is there from the first deletion to the last, so one that was cut off
/// is noticed, and the builds are gone for good before their objects go. Reads only a few
/// folders when there's nothing to free.
pub fn run() -> Result<()> {
    remove_folder(Path::new(workspace::WORK))?;
    let (builds, retired, objects) = (builds(), retired(), objects());
    let marker = objects.join(NEW);
    let unused = unused(&builds, &retired, Path::new(MOUNTS))?;
    if unused.is_empty() && !marker.exists() {
        return Ok(());
    }
    make_private(&marker)?;
    for folder in unused {
        remove_folder(&folder)?;
    }
    flush()?;
    sweep(&objects, &needed(&builds, &retired)?)?;
    let _ = fs::remove_dir(&retired);
    remove_folder(&marker)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_builds_that_were_in_use_since_the_start() {
        let scratch = tempfile::tempdir().unwrap();
        let [builds, retired, mounts] =
            ["builds", "retired", "mounts"].map(|name| scratch.path().join(name));
        for folder in [
            builds.join("v"),
            builds.join("v.ready"),
            builds.join("v.new"),
            retired.join("7"),
            retired.join("8"),
            mounts.join("8"),
        ] {
            fs::create_dir_all(folder).unwrap();
        }
        assert_eq!(
            unused(&builds, &retired, &mounts).unwrap(),
            [builds.join("v.new"), retired.join("7")]
        );
    }
}
