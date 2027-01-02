use luft_app::watch::{FolderWatcher, Report, Watch, WatchMask};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};
use std::time::Duration;
use tokio::sync::Notify;

static WANTED: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());
static CHANGED: Notify = Notify::const_new();
static WATCHER: LazyLock<Option<FolderWatcher>> = LazyLock::new(|| {
    let watch = Watch {
        events: WatchMask::CREATE
            | WatchMask::CLOSE_WRITE
            | WatchMask::MOVED_FROM
            | WatchMask::MOVED_TO
            | WatchMask::DELETE
            | WatchMask::ONLYDIR,
        report: Report::Entries,
        quiet: Duration::from_millis(300),
        latest: Duration::from_secs(2),
    };
    FolderWatcher::spawn(watch, |entries| {
        let wanted = WANTED.lock().unwrap();
        let concerns = |entry: &PathBuf| {
            wanted
                .iter()
                .any(|folder| entry.starts_with(folder) || folder.starts_with(entry))
        };
        if entries.iter().any(concerns) {
            CHANGED.notify_one();
        }
    })
    .inspect_err(|error| eprintln!("folders: {error}"))
    .ok()
});

/// Folders whose changes a page follows for as long as it keeps this. Only
/// one page does at a time.
pub struct Followed {
    folders: Vec<PathBuf>,
    depth: usize,
}

impl Followed {
    /// Follows `folders` and `depth` levels of folders inside them.
    pub fn new(folders: Vec<PathBuf>, depth: usize) -> Self {
        follow(&folders, depth);
        Self { folders, depth }
    }

    pub async fn changed(&self) {
        CHANGED.notified().await;
        follow(&self.folders, self.depth);
    }
}

impl Drop for Followed {
    fn drop(&mut self) {
        follow(&[], 0);
    }
}

fn with_subfolders(folder: PathBuf, depth: usize, found: &mut Vec<PathBuf>) {
    if depth > 0 {
        for entry in fs::read_dir(&folder).into_iter().flatten().flatten() {
            if entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                with_subfolders(entry.path(), depth - 1, found);
            }
        }
    }
    found.push(folder);
}

fn follow(folders: &[PathBuf], depth: usize) {
    let mut found = Vec::new();
    for folder in folders {
        match folder.ancestors().find(|path| path.is_dir()) {
            Some(existing) if existing == folder => {
                with_subfolders(folder.clone(), depth, &mut found);
            }
            existing => found.extend(existing.map(Path::to_owned)),
        }
    }
    *WANTED.lock().unwrap() = folders.to_vec();
    if let Some(watcher) = &*WATCHER
        && let Err(error) = watcher.watch(found)
    {
        eprintln!("folders: {error}");
    }
}
