//! Apps shared as a plain folder with the program inside, as many are in an archive: which
//! folders are apps, and installing them for this account. They run as the person, outside
//! any sandbox, like a program they downloaded.

mod electron;
mod icon;
mod launcher;
mod library;
mod naming;

use std::fs;
use std::path::{Path, PathBuf};

use crate::apps::appimage::Icon;
use electron::Electron;
use launcher::Entry;

pub use library::{Installed, find, install, list, place, remove};

/// A folder that holds an app, and what it says about it.
pub struct AppFolder {
    pub name: String,
    pub summary: Option<String>,
    pub version: Option<String>,
    pub icon: Option<Icon>,
    /// The program that starts it.
    pub program: PathBuf,
    /// Whether it opens windows, rather than writing to a terminal.
    pub graphical: bool,
    pub runs_here: bool,
    /// The name its windows go by.
    pub window_class: String,
    /// What its menu entry passes the program, such as `%U`.
    pub arguments: String,
    entry: Option<Entry>,
}

impl AppFolder {
    /// A value of the menu entry the folder came with.
    fn entry(&self, key: &str) -> Option<&str> {
        self.entry.as_ref()?.entry.get(key)
    }
}

/// Whether the folder holds an app.
pub fn is_app(folder: &Path) -> bool {
    launcher::find(folder).is_some()
}

/// The app in the folder, or nothing when it isn't one.
pub fn inspect(folder: &Path) -> Option<AppFolder> {
    let launcher = launcher::find(folder)?;
    let mut electron = Electron::open(folder);
    let program = launcher.path.file_name()?.to_string_lossy().into_owned();
    let stem = naming::stem(&program);
    let entry = launcher.entry.as_ref().map(|found| &found.entry);
    let named_icon = entry
        .and_then(|entry| entry.get("Icon"))
        .and_then(|icon| Path::new(icon).file_stem())
        .map(|icon| icon.to_string_lossy().into_owned());
    let names: Vec<&str> = named_icon
        .iter()
        .map(String::as_str)
        .chain([stem])
        .collect();
    let icon = icon::find(folder, &names)
        .or_else(|| electron.as_mut().and_then(|electron| electron.icon(stem)));
    let folder_name = folder.file_name()?.to_string_lossy();
    let electron = electron.as_ref();
    Some(AppFolder {
        name: entry
            .and_then(|entry| entry.get("Name"))
            .or_else(|| electron.and_then(Electron::name))
            .map_or_else(|| naming::tidy(&folder_name), str::to_owned),
        summary: entry
            .and_then(|entry| entry.get("Comment"))
            .or_else(|| electron.and_then(Electron::summary))
            .map(str::to_owned),
        version: electron.and_then(Electron::version).map(str::to_owned),
        window_class: entry
            .and_then(|entry| entry.get("StartupWMClass"))
            .or_else(|| electron.and_then(Electron::window_class))
            .unwrap_or(stem)
            .to_owned(),
        arguments: launcher.entry.as_ref().map_or_else(
            || if electron.is_some() { "%U" } else { "%F" }.to_owned(),
            |entry| entry.arguments.clone(),
        ),
        icon,
        program: launcher.path,
        graphical: launcher.graphical,
        runs_here: launcher.runs_here,
        entry: launcher.entry,
    })
}

/// How much space the folder takes.
pub fn size(folder: &Path) -> u64 {
    fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| match entry.file_type() {
            Ok(kind) if kind.is_dir() => size(&entry.path()),
            Ok(kind) if kind.is_file() => entry.metadata().map_or(0, |metadata| metadata.len()),
            _ => 0,
        })
        .sum()
}
