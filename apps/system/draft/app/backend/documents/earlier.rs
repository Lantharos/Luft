//! What the Draft that came from Schelf kept, taken over the first time this one opens.

use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use std::{fs, io};

use adler::App;
use serde::Deserialize;
use serde::de::DeserializeOwned;

use super::super::settings::{SETTINGS, View};
use super::backups;
use super::session::{Kept, SESSIONS, Session};
use super::write::{self, Stamp};

const SETTINGS_FILE: &str = "settings.json";
const WHOLE: &str = "session.json";
const FILES: &str = "files-session.json";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Settings {
    wrap: bool,
    font_size: u32,
    sidebar: bool,
    preview: bool,
    tabs: bool,
    tab_width: u8,
}

#[derive(Deserialize)]
struct Tabs {
    folder: Option<PathBuf>,
    expanded: Vec<PathBuf>,
    documents: Vec<Tab>,
    active: Option<String>,
}

#[derive(Deserialize)]
struct Tab {
    id: String,
    path: Option<PathBuf>,
    backup: Option<String>,
    stat: Option<Stat>,
}

#[derive(Deserialize)]
struct Stat {
    /// In milliseconds.
    modified: f64,
    size: u64,
}

impl Stat {
    fn of(path: &Path) -> Option<Self> {
        let metadata = fs::metadata(path).ok()?;
        let modified = metadata.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
        Some(Self {
            modified: modified.as_secs_f64() * 1000.0,
            size: metadata.len(),
        })
    }

    fn is(&self, other: &Self) -> bool {
        self.size == other.size && (self.modified - other.modified).abs() < 1.0
    }
}

pub fn take_over(app: &App) {
    let (Some(config), Some(state)) = (dirs::config_dir(), dirs::state_dir()) else {
        return;
    };
    let (config, state) = (config.join("draft"), state.join("draft"));
    if !config.is_dir() {
        return;
    }
    if let Some(known) = read::<Settings>(&config.join(SETTINGS_FILE)) {
        app.change(&SETTINGS, |settings| {
            settings.text_size = known.font_size;
            settings.wrap = known.wrap;
            settings.spaces = !known.tabs;
            settings.width = known.tab_width;
            settings.files = known.sidebar;
            if known.preview {
                settings.view = View::Both;
            }
        });
    }
    let copies = state.join("backups");
    let session = |name| Some(read::<Tabs>(&config.join(name))?.keep(app, &copies));
    let (whole, files) = (session(WHOLE), session(FILES));
    app.change(&SESSIONS, |sessions| {
        sessions.whole = whole.unwrap_or_default();
        sessions.files = files.unwrap_or_default();
    });
    for name in [SETTINGS_FILE, WHOLE, FILES] {
        let _ = fs::remove_file(config.join(name));
    }
    let _ = fs::remove_dir(config);
    let _ = fs::remove_dir(copies);
    let _ = fs::remove_dir(state);
}

fn read<T: DeserializeOwned>(path: &Path) -> Option<T> {
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}

impl Tabs {
    fn keep(self, app: &App, copies: &Path) -> Session {
        Session {
            folder: self.folder,
            expanded: self.expanded,
            tabs: self
                .documents
                .into_iter()
                .map(|tab| tab.keep(app, copies))
                .collect(),
            current: self.active,
        }
    }
}

impl Tab {
    fn keep(self, app: &App, copies: &Path) -> Kept {
        let changed = self.backup.is_some_and(|name| {
            let copy = copies.join(name);
            move_copy(app, &copy, &self.id, self.path.as_deref()).is_ok()
        });
        let stamp = self.path.as_deref().and_then(|path| {
            let known = self
                .stat
                .is_some_and(|stat| Stat::of(path).is_some_and(|now| now.is(&stat)));
            known.then(|| Stamp::of(path).ok()).flatten()
        });
        Kept {
            name: self.id,
            path: self.path,
            changed,
            stamp,
            ..Kept::default()
        }
    }
}

/// Copies were always written with plain line endings, whatever their file has.
fn move_copy(app: &App, copy: &Path, name: &str, file: Option<&Path>) -> io::Result<()> {
    let text = fs::read_to_string(copy)?;
    let returns = file
        .and_then(|file| fs::read(file).ok())
        .is_some_and(|bytes| bytes.windows(2).any(|pair| pair == b"\r\n"));
    let text = match returns {
        true => text.replace('\n', "\r\n"),
        false => text,
    };
    write::replace(&backups::path(app, name)?, text.as_bytes())?;
    fs::remove_file(copy)
}
