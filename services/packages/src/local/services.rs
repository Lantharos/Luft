use std::collections::BTreeSet;
use std::ffi::OsString;
use std::fs;
use std::io::ErrorKind;
use std::os::fd::AsRawFd;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::Result;
use rustix::fs::CWD;
use rustix::mount::{OpenTreeFlags, open_tree};

use crate::activation::units;
use luft_command::text;

const UNITS: &str = "/usr/local/lib/systemd/system";
const SYSTEM: &str = "usr/lib/systemd/system";
const PULLING_IN: [&str; 2] = [".wants", ".requires"];

fn names(folder: &Path) -> Result<Vec<OsString>> {
    match fs::read_dir(folder) {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(Vec::new()),
        entries => Ok(entries?
            .map(|entry| Ok(entry?.file_name()))
            .collect::<std::io::Result<_>>()?),
    }
}

/// The files of the services in `/usr/local`, and of those that extensions merged over Luft's.
pub fn files() -> Result<Vec<PathBuf>> {
    let flags = OpenTreeFlags::OPEN_TREE_CLONE | OpenTreeFlags::OPEN_TREE_CLOEXEC;
    let image = open_tree(CWD, "/", flags)?;
    let lufts: BTreeSet<_> =
        names(&Path::new("/proc/self/fd").join(format!("{}/{SYSTEM}", image.as_raw_fd())))?
            .into_iter()
            .collect();
    let extensions = Path::new("/").join(SYSTEM);
    let added = names(&extensions)?
        .into_iter()
        .filter(|name| !lufts.contains(name))
        .map(|name| extensions.join(name));
    Ok(names(Path::new(UNITS))?
        .into_iter()
        .map(|name| Path::new(UNITS).join(name))
        .chain(added)
        .filter(|path| path.extension().is_some_and(|kind| kind == "service"))
        .collect())
}

/// The targets that pull in units through a folder next to them, with those units.
fn pulled_in(units: &Path) -> Result<Vec<(String, Vec<String>)>> {
    let mut found = Vec::new();
    for folder in names(units)? {
        let Some(target) = folder.to_str().and_then(|name| {
            PULLING_IN
                .iter()
                .find_map(|kind| name.strip_suffix(kind))
                .filter(|unit| unit.ends_with(".target"))
        }) else {
            continue;
        };
        let wanted = names(&units.join(&folder))?
            .into_iter()
            .filter_map(|name| name.into_string().ok())
            .collect();
        found.push((target.to_owned(), wanted));
    }
    Ok(found)
}

/// Whether systemd has reached a target, or is on its way there without knowing these units yet.
fn reached(shown: &str) -> bool {
    shown.lines().any(|line| {
        line == "ActiveState=active" || line.strip_prefix("Job=").is_some_and(|job| !job.is_empty())
    })
}

/// Starts what the links beside the units turn on. The start's targets are queued before these
/// units can be read, so systemd doesn't start them by itself.
pub fn start() -> Result<()> {
    let found = pulled_in(Path::new(UNITS))?;
    if found.is_empty() {
        return Ok(());
    }
    let shown = text(
        Command::new("systemctl")
            .args(["show", "--property=ActiveState,Job"])
            .args(found.iter().map(|(target, _)| target)),
    )?;
    let starting = shown
        .split("\n\n")
        .zip(found)
        .filter(|(state, _)| reached(state))
        .flat_map(|(_, (_, wanted))| wanted);
    units::start(&["start", "--no-block"], starting)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_what_targets_pull_in() {
        let units = tempfile::tempdir().unwrap();
        for name in [
            "multi-user.target.wants/notes.service",
            "notes.service.wants/index.service",
            "notes.service",
        ] {
            let path = units.path().join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, "").unwrap();
        }
        assert_eq!(
            pulled_in(units.path()).unwrap(),
            [(
                "multi-user.target".to_owned(),
                vec!["notes.service".to_owned()]
            )]
        );
    }
}
