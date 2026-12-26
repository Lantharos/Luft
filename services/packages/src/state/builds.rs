use std::fs::{self, DirBuilder, File};
use std::io::ErrorKind;
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use rustix::fs::{CWD, RenameFlags, renameat_with};

use super::manifest::Build;
use super::requested::Requested;
use super::sources::Sources;
use super::state;

pub const IMAGE: &str = "image";
const MANIFEST: &str = "build.json";

/// A build that's still being made, which nothing reads.
pub const UNFINISHED: &str = ".new";

/// A whole build that's about to be used, or right after a switch the one before.
pub const READY: &str = ".ready";

pub fn builds() -> PathBuf {
    state("builds")
}

/// Whole builds that were replaced. What was merged from one can be in use until the restart.
pub fn retired() -> PathBuf {
    state("retired")
}

pub fn folder(digest: &str, suffix: &str) -> PathBuf {
    builds().join(format!("{digest}{suffix}"))
}

/// Makes a folder only root can look into, since a package's files may be secret.
pub fn make_private(folder: &Path) -> Result<()> {
    DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(folder)
        .with_context(|| format!("Making {}", folder.display()))
}

pub fn load(folder: &Path) -> Option<Build> {
    Build::load(&folder.join(MANIFEST)).ok()
}

/// The number of a build's image, which names the build where it's mounted and once it's
/// retired. No other image ever gets the same one.
pub fn number(folder: &Path) -> Result<String> {
    let image = folder.join(IMAGE);
    let metadata = fs::metadata(&image).with_context(|| format!("Reading {}", image.display()))?;
    Ok(metadata.ino().to_string())
}

/// Swaps the whole build beside the one of `digest` with it, or puts it in place when there's
/// none.
pub fn exchange(digest: &str) -> Result<()> {
    exchange_in(&builds(), digest)
}

fn exchange_in(builds: &Path, digest: &str) -> Result<()> {
    let (current, ready) = (builds.join(digest), builds.join(format!("{digest}{READY}")));
    let flags = if current.exists() {
        RenameFlags::EXCHANGE
    } else {
        RenameFlags::empty()
    };
    renameat_with(CWD, &ready, CWD, &current, flags).context("Putting the new build in place")
}

/// The folder of the build of `digest` made for the packages and sources there are now. A
/// switch puts the new build in place just before the list is saved, so after a power cut
/// between the two it's the one beside it, which is put back.
pub fn matching(digest: &str, requested: &Requested, sources: &Sources) -> Result<Option<PathBuf>> {
    matching_in(&builds(), digest, requested, sources)
}

fn matching_in(
    builds: &Path,
    digest: &str,
    requested: &Requested,
    sources: &Sources,
) -> Result<Option<PathBuf>> {
    let made = |folder: &Path| {
        load(folder).is_some_and(|build| build.requested == *requested && sources.cover(&build))
    };
    let current = builds.join(digest);
    if made(&current) {
        return Ok(Some(current));
    }
    if !made(&builds.join(format!("{digest}{READY}"))) {
        return Ok(None);
    }
    exchange_in(builds, digest)?;
    Ok(Some(current))
}

/// Gives the build made in the unfinished folder of `digest` the name of a whole one, once all
/// of it is on the drive.
pub fn finish(digest: &str, build: &Build) -> Result<()> {
    let unfinished = folder(digest, UNFINISHED);
    build.save(&unfinished.join(MANIFEST))?;
    File::open(&unfinished)?.sync_all()?;
    fs::rename(&unfinished, folder(digest, READY)).context("Keeping the new build")?;
    File::open(builds())?.sync_all()?;
    Ok(())
}

/// Takes a whole build out of use, if it's there. The cleanup deletes it once nothing can use
/// it any more.
pub fn retire(folder: &Path) -> Result<()> {
    if !folder.exists() {
        return Ok(());
    }
    make_private(&retired())?;
    fs::rename(folder, retired().join(number(folder)?))
        .with_context(|| format!("Retiring {}", folder.display()))
}

/// Every whole build there is for any version.
pub fn whole() -> Result<Vec<PathBuf>> {
    Ok(listed(&builds())?
        .into_iter()
        .filter(|folder| !unfinished(folder))
        .collect())
}

pub fn unfinished(folder: &Path) -> bool {
    folder
        .to_str()
        .is_some_and(|name| name.ends_with(UNFINISHED))
}

/// What's in `folder`, or nothing when it isn't there.
pub fn listed(folder: &Path) -> Result<Vec<PathBuf>> {
    match fs::read_dir(folder) {
        Ok(entries) => entries
            .map(|entry| Ok(entry?.path()))
            .collect::<std::io::Result<_>>()
            .with_context(|| format!("Reading {}", folder.display())),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(error).with_context(|| format!("Reading {}", folder.display())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_the_whole_build_made_for_the_list() {
        let scratch = tempfile::tempdir().unwrap();
        let requested = |name: &str| Requested::from([name.to_owned()]);
        for (folder, name) in [("v", "new"), ("v.ready", "old"), ("v.new", "unfinished")] {
            let folder = scratch.path().join(folder);
            fs::create_dir(&folder).unwrap();
            let build = Build {
                requested: requested(name),
                ..Build::default()
            };
            build.save(&folder.join(MANIFEST)).unwrap();
        }
        let current = scratch.path().join("v");
        for (list, found) in [
            ("new", Some(&current)),
            ("old", Some(&current)),
            ("old", Some(&current)),
            ("new", Some(&current)),
            ("unfinished", None),
        ] {
            let list = requested(list);
            let matching = matching_in(scratch.path(), "v", &list, &Sources::default()).unwrap();
            assert_eq!(matching.as_ref(), found);
            if let Some(folder) = matching {
                assert_eq!(load(&folder).unwrap().requested, list);
            }
        }
    }
}
