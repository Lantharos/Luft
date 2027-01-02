use std::path::PathBuf;
use std::time::Duration;

use adler::{App, Event, State, command};
use luft_app::watch::{FolderWatcher, Report, Watch, WatchMask};
use magpie_lib::folder::{self, Listing};

/// The open folder, once something in it changed.
pub static FOLDER: Event<Listing> = Event::new("folder");

pub const WATCH: Watch = Watch {
    events: WatchMask::CREATE
        .union(WatchMask::DELETE)
        .union(WatchMask::MOVED_FROM)
        .union(WatchMask::MOVED_TO)
        .union(WatchMask::CLOSE_WRITE),
    report: Report::Folders,
    quiet: Duration::from_millis(150),
    latest: Duration::from_millis(600),
};

/// Follows the open folder.
pub struct Following(Option<FolderWatcher>);

impl Following {
    pub fn new(app: &App) -> Self {
        let app = app.clone();
        let changed = move |folders: Vec<PathBuf>| {
            for folder in folders {
                if let Ok(listing) = folder::list(&folder) {
                    app.emit(&FOLDER, listing);
                }
            }
        };
        Self(FolderWatcher::spawn(WATCH, changed).ok())
    }
}

/// Reads a folder, or the one a file is in, and follows it from then on.
#[command]
pub async fn read_folder(following: State<Following>, path: PathBuf) -> Result<Listing, String> {
    let folder = folder::around(&path).ok_or_else(|| path.display().to_string())?;
    if let Some(watcher) = &following.0 {
        let _ = watcher.watch([folder.clone()]);
    }
    adler::blocking(move || folder::list(&folder)).await
}
