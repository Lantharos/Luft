//! Installing over a volume with little room. Most of what a build installs is stored already,
//! so packages go in a few at a time, and each time their files take on the blocks of the
//! stored objects before the next ones come.

use std::collections::HashMap;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result};
use luft_command::{run, text};

use super::resolve::rpm::Rpm;
use super::root::links::Links;
use super::stage::inside;
use crate::store;
use crate::store::objects::{self, Copy};

/// How much of what the packages bring isn't stored yet and stays on the volume.
pub fn new(rpms: &[&Rpm]) -> u64 {
    rpms.iter()
        .flat_map(|rpm| &rpm.files)
        .filter(|file| {
            file.digest
                .as_ref()
                .is_none_or(|digest| objects::stored(digest, file.size).is_none())
        })
        .map(|file| file.size)
        .sum()
}

/// The packages in the order rpm would install them all at once in, dependencies first. It's
/// noted by installing them into a database of their own, without any of their files.
fn ordered<'a>(rpms: &[&'a Rpm]) -> Result<Vec<&'a Rpm>> {
    let database = tempfile::tempdir()?;
    let rpm = || {
        let mut command = Command::new("rpm");
        command.arg("--dbpath").arg(database.path());
        command
    };
    run(rpm()
        .args(["--install", "--justdb", "--noscripts", "--notriggers"])
        .args(["--nodeps", "--nosignature", "--noplugins", "--ignoresize"])
        .args(rpms.iter().map(|rpm| &rpm.path)))
    .context("Ordering the packages")?;
    let list = text(rpm().args([
        "--query",
        "--all",
        "--queryformat",
        "%{DBINSTANCE}\\t%{NAME}\\t%{ARCH}\\n",
    ]))?;
    let places: HashMap<(&str, &str), u32> = list
        .lines()
        .filter_map(|line| {
            let (place, package) = line.split_once('\t')?;
            Some((package.split_once('\t')?, place.parse().ok()?))
        })
        .collect();
    let mut ordered = rpms.to_vec();
    ordered.sort_by_key(|rpm| places.get(&(rpm.name.as_str(), rpm.arch.as_str())));
    Ok(ordered)
}

/// The packages in pieces of at most `most` bytes each, or of one package that's larger.
pub fn split<'a>(rpms: &[&'a Rpm], most: u64) -> Result<Vec<Vec<&'a Rpm>>> {
    if rpms.is_empty() {
        return Ok(Vec::new());
    }
    let mut pieces: Vec<Vec<&Rpm>> = Vec::new();
    let mut size = 0;
    for rpm in ordered(rpms)? {
        match pieces.last_mut() {
            Some(piece) if size + rpm.size <= most => piece.push(rpm),
            _ => {
                pieces.push(vec![rpm]);
                size = 0;
            }
        }
        size += rpm.size;
    }
    Ok(pieces)
}

/// Has what was just installed into `upper` use the blocks of the objects that have the same
/// content, and waits until the space of its own is free again.
pub fn give_back(root: &Path, upper: &Path, rpms: &[&Rpm]) -> Result<()> {
    let mut links = Links::of(root)?;
    let mut copies = Vec::new();
    for file in rpms.iter().flat_map(|rpm| &rpm.files) {
        let path = Path::new(&file.path);
        let Some(folder) = path.parent() else {
            continue;
        };
        let at = inside(upper, path);
        if let Ok(found) = at.symlink_metadata()
            && found.is_file()
            && links.folder(folder)? == folder
            && let Some(object) = file
                .digest_of(&found)
                .and_then(|digest| objects::stored(digest, file.size))
        {
            copies.push(Copy { file: at, object });
        }
    }
    objects::share(&copies)?;
    store::flush()
}
