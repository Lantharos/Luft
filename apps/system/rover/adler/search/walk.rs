#[path = "../../desktop/src/search/kinds.rs"]
mod kinds;
#[path = "../../desktop/src/search/matcher.rs"]
mod matcher;

use super::{ATTRIBUTES, Entry};
use crate::Sender;
use gio::{Cancellable, File, FileQueryInfoFlags, glib, prelude::*};
use ignore::{DirEntry, WalkBuilder, WalkState};
use matcher::{Found, Matcher, SearchQuery};
use serde::Serialize;
use std::{
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicU64, AtomicUsize, Ordering},
        mpsc::{self, RecvTimeoutError},
    },
    time::{Duration, Instant},
};

const LIMIT: usize = 2000;
/// How often what is found so far is shown.
const PACE: Duration = Duration::from_millis(60);
/// Folders that hold no files of anyone's.
const ROOTS: [&str; 4] = ["/proc", "/sys", "/dev", "/run/user"];

/// Something found, with where it is below the folder that was searched.
#[derive(Serialize)]
struct Hit {
    #[serde(flatten)]
    entry: Entry,
    #[serde(skip_serializing_if = "Option::is_none")]
    snippet: Option<String>,
}

#[derive(Serialize)]
struct Results {
    id: u64,
    items: Vec<Hit>,
    done: bool,
    truncated: bool,
}

impl Results {
    fn new(id: u64) -> Self {
        Self {
            id,
            items: Vec::new(),
            done: false,
            truncated: false,
        }
    }
}

/// Sends what is found in groups, until the search is over or another one starts.
fn report(
    id: u64,
    current: &AtomicU64,
    count: &AtomicUsize,
    hits: mpsc::Receiver<Hit>,
    out: &Sender,
) {
    let mut open = true;
    while open {
        let mut batch = Results::new(id);
        let deadline = Instant::now() + PACE;
        loop {
            match hits.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
                Ok(hit) => batch.items.push(hit),
                Err(RecvTimeoutError::Timeout) => break,
                Err(RecvTimeoutError::Disconnected) => {
                    open = false;
                    break;
                }
            }
        }
        if id != current.load(Ordering::Relaxed) {
            return;
        }
        if open && batch.items.is_empty() {
            continue;
        }
        batch.done = !open;
        batch.truncated = count.load(Ordering::Relaxed) > LIMIT;
        out.send("rover.results", &batch);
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

fn walk(id: u64, current: &AtomicU64, mut query: SearchQuery, out: &Sender) -> Option<()> {
    let root = File::for_uri(&query.root).path()?;
    if rover_lib::vaults::inside_locked(&root) {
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
        let counted = &count;
        scope.spawn(move || report(id, current, counted, hits, out));
        WalkBuilder::new(&search.root)
            .standard_filters(false)
            .hidden(!query.show_hidden)
            .follow_links(false)
            .threads(std::thread::available_parallelism().map_or(4, usize::from))
            .filter_entry(move |item| {
                item.depth() == 0
                    || !(ROOTS.iter().any(|root| item.path() == Path::new(root))
                        || (!within && item.path() == cloud)
                        || rover_lib::vaults::is_locked(
                            item.path(),
                            item.file_type().is_some_and(|kind| kind.is_dir()),
                        ))
            })
            .build_parallel()
            .run(|| {
                let found = found.clone();
                let (search, count) = (&search, &count);
                Box::new(move |item| {
                    if id != current.load(Ordering::Relaxed)
                        || count.load(Ordering::Relaxed) > LIMIT
                    {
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
    Some(())
}

pub(super) fn worker(out: Sender) -> impl Fn(&str) {
    let current = Arc::new(AtomicU64::new(0));
    move |json| {
        current.store(0, Ordering::Relaxed);
        if let Ok((id, query)) = serde_json::from_str::<(u64, SearchQuery)>(json) {
            current.store(id, Ordering::Relaxed);
            let token = current.clone();
            let out = out.clone();
            std::thread::spawn(move || {
                if walk(id, &token, query, &out).is_none() {
                    out.send(
                        "rover.results",
                        &Results {
                            done: true,
                            ..Results::new(id)
                        },
                    );
                }
            });
        }
    }
}
