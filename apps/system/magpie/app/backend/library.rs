use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use adler::{App, Channel, Event, State, command};
use luft_app::watch::FolderWatcher;
use magpie_lib::library::{Found, Section};

use super::folder::WATCH;

/// Something was added to a part of the library, or taken out of it.
pub static CHANGED: Event<Section> = Event::new("library-changed");

type Folders = Arc<Mutex<HashMap<Section, Vec<PathBuf>>>>;

/// Follows the folders of the library that were looked at.
pub struct Library {
    folders: Folders,
    watcher: Option<FolderWatcher>,
}

impl Library {
    pub fn new(app: &App) -> Self {
        let folders = Folders::default();
        let (app, followed) = (app.clone(), folders.clone());
        let changed = move |changed: Vec<PathBuf>| {
            for (&section, folders) in &*followed.lock().unwrap() {
                if changed.iter().any(|folder| folders.contains(folder)) {
                    app.emit(&CHANGED, section);
                }
            }
        };
        Self {
            folders,
            watcher: FolderWatcher::spawn(WATCH, changed).ok(),
        }
    }

    fn follow(&self, section: Section, folders: Vec<PathBuf>) {
        let all: Vec<PathBuf> = {
            let mut followed = self.folders.lock().unwrap();
            followed.insert(section, folders);
            followed.values().flatten().cloned().collect()
        };
        if let Some(watcher) = &self.watcher {
            let _ = watcher.watch(all);
        }
    }
}

/// Goes through a part of the library, newest first, and says what it finds on the way.
#[command]
pub async fn scan(library: State<Library>, section: Section, found: Channel<Found>) {
    let folders = adler::blocking(move || section.scan(|batch| found.send(batch))).await;
    library.follow(section, folders);
}
