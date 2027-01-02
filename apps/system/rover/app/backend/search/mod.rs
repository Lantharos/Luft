mod kinds;
mod matcher;

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::time::{Duration, Instant};

use adler::{Channel, State, Type, command};
use gio::prelude::*;
use gio::{Cancellable, File, FileQueryInfoFlags, glib};
use ignore::{DirEntry, WalkBuilder, WalkState};
use rover_lib::vaults;
use serde::Serialize;

use super::folder::entry::{ATTRIBUTES, Entry};
use matcher::{Found, Matcher, SearchQuery};

const LIMIT: usize = 2000;
/// How often what is found so far is shown.
const PACE: Duration = Duration::from_millis(60);
/// Folders that hold no files of anyone's.
const ROOTS: [&str; 4] = ["/proc", "/sys", "/dev", "/run/user"];

/// Something found, with where it is below the folder that was searched.
#[derive(Serialize, Type)]
pub struct Hit {
    #[serde(flatten)]
    entry: Entry,
    /// The line it was found in, when it's not for its name.
    #[serde(skip_serializing_if = "Option::is_none")]
    snippet: Option<String>,
}

/// Counts the searches, as only the last one goes on.
#[derive(Default)]
pub struct Searches(Arc<AtomicU64>);

/// A search that goes on until another one starts.
struct Turn {
    number: u64,
    last: Arc<AtomicU64>,
}

impl Searches {
    fn next(&self) -> Turn {
        Turn {
            number: self.0.fetch_add(1, Ordering::Relaxed) + 1,
            last: self.0.clone(),
        }
    }
}

impl Turn {
    fn over(&self) -> bool {
        self.last.load(Ordering::Relaxed) != self.number
    }
}

/// Sends what is found in groups, until the search is over.
fn report(turn: &Turn, hits: mpsc::Receiver<Hit>, told: &Channel<Vec<Hit>>) {
    let mut open = true;
    while open {
        let mut batch = Vec::new();
        let deadline = Instant::now() + PACE;
        loop {
            match hits.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
                Ok(hit) => batch.push(hit),
                Err(RecvTimeoutError::Timeout) => break,
                Err(RecvTimeoutError::Disconnected) => {
                    open = false;
                    break;
                }
            }
        }
        if turn.over() {
            return;
        }
        if !batch.is_empty() {
            told.send(batch);
        }
    }
}

struct Search {
    root: PathBuf,
    matcher: Matcher,
    /// Finds links by name alone, so a search in files doesn't read what they lead to.
    names: Option<Matcher>,
}

impl Search {
    fn find(&self, item: &DirEntry) -> Option<Hit> {
        let path = item.path();
        let kind = item.file_type()?;
        let matcher = self
            .names
            .as_ref()
            .filter(|_| kind.is_symlink())
            .unwrap_or(&self.matcher);
        let name = glib::filename_display_name(item.file_name());
        let found = matcher.find(path, &name, kind.is_dir(), || path.symlink_metadata().ok())?;
        let parent = path.parent()?;
        let info = File::for_path(path)
            .query_info(ATTRIBUTES, FileQueryInfoFlags::NONE, Cancellable::NONE)
            .ok()?;
        let mut entry = Entry::new(&File::for_path(parent), info);
        entry.location = parent
            .strip_prefix(&self.root)
            .ok()
            .filter(|below| !below.as_os_str().is_empty())
            .map(|below| glib::filename_display_name(below).into());
        Some(Hit {
            entry,
            snippet: match found {
                Found::Name => None,
                Found::Content(text) => Some(text),
            },
        })
    }
}

/// Goes through everything below a folder, and gives whether there was more than is shown.
fn walk(turn: &Turn, mut query: SearchQuery, told: &Channel<Vec<Hit>>) -> Option<bool> {
    let root = File::for_uri(&query.root).path()?;
    if vaults::inside_locked(&root) {
        return None;
    }
    let cloud = glib::home_dir().join("Cloud");
    let within = root.starts_with(&cloud);
    query.contents &= !within;
    let matcher = Matcher::new(&query).ok()?;
    let names = query.contents.then(|| {
        query.contents = false;
        Matcher::new(&query).expect("name search has no content pattern")
    });
    let search = Search {
        root,
        matcher,
        names,
    };
    let count = AtomicUsize::new(0);
    let (found, hits) = mpsc::channel();
    std::thread::scope(|scope| {
        scope.spawn(move || report(turn, hits, told));
        WalkBuilder::new(&search.root)
            .standard_filters(false)
            .hidden(!query.show_hidden)
            .follow_links(false)
            .threads(std::thread::available_parallelism().map_or(4, usize::from))
            .filter_entry(move |item| {
                item.depth() == 0
                    || !(ROOTS.iter().any(|root| item.path() == Path::new(root))
                        || (!within && item.path() == cloud)
                        || vaults::is_locked(
                            item.path(),
                            item.file_type().is_some_and(|kind| kind.is_dir()),
                        ))
            })
            .build_parallel()
            .run(|| {
                let found = found.clone();
                let (search, count) = (&search, &count);
                Box::new(move |item| {
                    if turn.over() || count.load(Ordering::Relaxed) > LIMIT {
                        return WalkState::Quit;
                    }
                    if let Ok(item) = item
                        && item.depth() > 0
                        && let Some(hit) = search.find(&item)
                        && count.fetch_add(1, Ordering::Relaxed) < LIMIT
                    {
                        let _ = found.send(hit);
                    }
                    WalkState::Continue
                })
            });
        drop(found);
    });
    Some(count.load(Ordering::Relaxed) > LIMIT)
}

/// Searches below a folder in place of any search before, and says what it finds on the way. Gives
/// whether there is more than it shows.
#[command]
pub async fn search(
    searches: State<Searches>,
    query: SearchQuery,
    found: Channel<Vec<Hit>>,
) -> bool {
    let turn = searches.next();
    adler::blocking(move || walk(&turn, query, &found).unwrap_or_default()).await
}

#[command]
pub fn stop_search(searches: State<Searches>) {
    searches.next();
}
