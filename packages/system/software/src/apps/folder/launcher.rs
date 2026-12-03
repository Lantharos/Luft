//! Which program in a folder starts the app. Only programs at the top of the folder or in its
//! `bin` count, so a folder of documents or a program's source code is never taken for an app.

use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use super::naming;
use crate::apps::desktop::DesktopEntry;
use crate::apps::program::{self, Program};

const PLACES: [&str; 2] = ["", "bin"];
const ENTRY_FOLDERS: [&str; 2] = ["", "share/applications"];
const ELF: &[u8; 4] = b"\x7fELF";
pub const IMAGE_EXTENSIONS: [&str; 2] = ["png", "svg"];

enum Kind {
    Program(Program),
    Script,
}

struct Candidate {
    path: PathBuf,
    kind: Kind,
}

impl Candidate {
    fn name(&self) -> &str {
        self.path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or_default()
    }

    fn graphical(&self) -> bool {
        matches!(
            self.kind,
            Kind::Program(Program {
                graphical: true,
                ..
            })
        )
    }
}

/// The menu entry a folder came with.
pub struct Entry {
    pub entry: DesktopEntry,
    /// What it passes the program after its name, such as `%U`.
    pub arguments: String,
}

/// The program that starts the app in a folder.
pub struct Launcher {
    pub path: PathBuf,
    pub graphical: bool,
    pub runs_here: bool,
    pub entry: Option<Entry>,
}

fn is_library(name: &str) -> bool {
    name.ends_with(".so") || name.contains(".so.")
}

fn candidate(path: PathBuf, top: bool) -> Option<Candidate> {
    let name = path.file_name()?.to_str()?;
    if is_library(name) || !path.is_file() {
        return None;
    }
    let mut start = [0u8; 4];
    File::open(&path).ok()?.read_exact(&mut start).ok()?;
    if start == *ELF {
        let kind = Kind::Program(program::inspect(&path)?);
        return Some(Candidate { path, kind });
    }
    (!top && start.starts_with(b"#!")).then_some(Candidate {
        path,
        kind: Kind::Script,
    })
}

fn candidates(folder: &Path) -> Vec<Candidate> {
    let mut found: Vec<Candidate> = PLACES
        .iter()
        .flat_map(|place| {
            fs::read_dir(folder.join(place))
                .into_iter()
                .flatten()
                .flatten()
                .filter_map(|entry| candidate(entry.path(), place.is_empty()))
        })
        .collect();
    found.sort_by_key(|candidate| matches!(candidate.kind, Kind::Script));
    found
}

fn entries(folder: &Path) -> impl Iterator<Item = DesktopEntry> {
    ENTRY_FOLDERS
        .iter()
        .flat_map(|place| fs::read_dir(folder.join(place)).into_iter().flatten())
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == "desktop")
        })
        .filter_map(|path| DesktopEntry::read(&path))
        .filter(DesktopEntry::visible)
}

/// The program an `Exec` line starts, and the arguments it passes it.
fn command(exec: &str) -> Option<(&str, String)> {
    let mut words = exec
        .split_whitespace()
        .skip_while(|word| *word == "env" || word.contains('='));
    let program = words.next()?.trim_matches('"');
    Some((program, words.collect::<Vec<_>>().join(" ")))
}

fn runs_here(candidate: &Candidate, all: &[Candidate]) -> bool {
    let runs = |candidate: &Candidate| match &candidate.kind {
        Kind::Program(program) => Some(program.runs_here),
        Kind::Script => None,
    };
    runs(candidate).unwrap_or_else(|| all.iter().filter_map(runs).all(|here| here))
}

fn from_entry(folder: &Path, candidates: &[Candidate]) -> Option<Launcher> {
    entries(folder).find_map(|entry| {
        let (program, arguments) = command(entry.get("Exec")?)?;
        let name = Path::new(program).file_name()?;
        let chosen = candidates
            .iter()
            .find(|candidate| candidate.path.file_name() == Some(name))?;
        Some(Launcher {
            path: chosen.path.clone(),
            graphical: entry.get("Terminal") != Some("true"),
            runs_here: runs_here(chosen, candidates),
            entry: Some(Entry { entry, arguments }),
        })
    })
}

fn libraries_open_windows(folder: &Path) -> bool {
    fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.file_name().to_str().is_some_and(is_library))
        .any(|entry| program::library_opens_windows(&entry.path()))
}

fn icon_beside(script: &Path, name: &str) -> bool {
    let stem = naming::stem(name);
    IMAGE_EXTENSIONS.iter().any(|extension| {
        script
            .with_file_name(format!("{stem}.{extension}"))
            .is_file()
    })
}

fn named_after(folder: &str, candidate: &Candidate) -> bool {
    let name = candidate.name();
    naming::matches(folder, name)
        && match candidate.kind {
            Kind::Program(Program { graphical, .. }) => {
                graphical || candidate.path.parent().is_some_and(libraries_open_windows)
            }
            Kind::Script => icon_beside(&candidate.path, name),
        }
}

/// The program that starts the app in the folder, or nothing when the folder isn't an app.
pub fn find(folder: &Path) -> Option<Launcher> {
    let candidates = candidates(folder);
    if candidates.is_empty() {
        return None;
    }
    if let Some(launcher) = from_entry(folder, &candidates) {
        return Some(launcher);
    }
    let folder_name = folder.file_name()?.to_string_lossy();
    let chosen = candidates
        .iter()
        .find(|candidate| named_after(&folder_name, candidate))
        .or_else(|| {
            let mut graphical = candidates.iter().filter(|candidate| candidate.graphical());
            graphical.next().filter(|_| graphical.next().is_none())
        })?;
    Some(Launcher {
        path: chosen.path.clone(),
        graphical: true,
        runs_here: runs_here(chosen, &candidates),
        entry: None,
    })
}
