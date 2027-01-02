//! What happens to open files and folders outside of Draft.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::time::Duration;

use adler::edit::Document;
use adler::{App, Event, State, command};
use luft_app::watch::{FolderWatcher, Report, Watch, WatchMask};

use super::write::Stamp;
use super::{Disk, Documents};

/// Folders that have other files in them than before.
pub static FOLDERS_CHANGED: Event<Vec<PathBuf>> = Event::new("folders_changed");

pub struct Watched(FolderWatcher);

impl Watched {
    pub fn new(app: &App) -> std::io::Result<Self> {
        let app = app.clone();
        let watch = Watch {
            events: WatchMask::CREATE
                | WatchMask::DELETE
                | WatchMask::MOVED_FROM
                | WatchMask::MOVED_TO
                | WatchMask::CLOSE_WRITE
                | WatchMask::ATTRIB
                | WatchMask::DELETE_SELF
                | WatchMask::MOVE_SELF,
            report: Report::Entries,
            quiet: Duration::from_millis(120),
            latest: Duration::from_millis(600),
        };
        let watcher = FolderWatcher::spawn(watch, move |paths| {
            let here = app.clone();
            app.spawn(async move {
                adler::spawn(async move { here.state::<Documents>().look(paths).await });
            });
        })?;
        Ok(Self(watcher))
    }
}

/// Keeps what is written in the document, whatever happened to its file.
#[command]
pub fn keep_mine(documents: State<Documents>, document: Document) {
    documents.change(&document, |open| {
        open.stamp = open.path.as_deref().and_then(|path| Stamp::of(path).ok());
        open.disk = Disk::Current;
    });
}

impl Documents {
    /// Watches the folders of everything that is open or in sight.
    pub(super) fn watch(&self) {
        let open = self.open.borrow();
        let layout = self.layout.borrow();
        let files = open
            .iter()
            .filter_map(|open| open.path.as_deref()?.parent());
        let folders = layout.folder.iter().chain(&layout.expanded);
        let all: BTreeSet<&Path> = files.chain(folders.map(PathBuf::as_path)).collect();
        // A folder that can't be watched only stays as it was when it was opened.
        let _ = self.watched.0.watch(all.into_iter().map(Into::into));
    }

    async fn look(&self, paths: Vec<PathBuf>) {
        let folders: BTreeSet<&Path> = paths.iter().filter_map(|path| path.parent()).collect();
        let folders = folders.into_iter().map(Into::into).collect();
        self.app.emit(&FOLDERS_CHANGED, folders);
        let touched: Vec<(Document, PathBuf, Option<Stamp>)> = {
            let open = self.open.borrow();
            open.iter()
                .filter(|open| !open.saving)
                .filter_map(|open| Some((open, open.path.clone()?)))
                .filter(|(_, path)| paths.contains(path))
                .map(|(open, path)| (open.document.clone(), path, open.stamp.clone()))
                .collect()
        };
        for (document, path, known) in touched {
            let now = Stamp::of(&path).ok();
            let changed = self
                .with(&document, |open| open.is_changed())
                .unwrap_or(false);
            if now.is_none() {
                self.change(&document, |open| open.disk = Disk::Gone);
            } else if now == known {
                self.change(&document, |open| open.disk = Disk::Current);
            } else if changed || self.reload(&document, None).await.is_err() {
                self.change(&document, |open| open.disk = Disk::Changed);
            }
        }
    }
}
