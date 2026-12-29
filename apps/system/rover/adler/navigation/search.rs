#[path = "../../desktop/src/search/kinds.rs"]
mod kinds;
#[path = "../../desktop/src/search/matcher.rs"]
mod matcher;

use crate::Sender;
use gio::{File, glib, prelude::*};
use matcher::{Found, Matcher, SearchQuery};
use serde::Serialize;
use std::{
    path::Path,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant},
};
use walkdir::WalkDir;

const LIMIT: usize = 2000;
const ROOTS: [&str; 4] = ["/proc", "/sys", "/dev", "/run/user"];

#[derive(Serialize)]
struct Hit {
    name: String,
    uri: String,
    parent: String,
    directory: bool,
    mime: Option<String>,
    path: String,
    thumbnail: Option<String>,
    snippet: Option<String>,
}

#[derive(Serialize)]
struct Results {
    id: u64,
    items: Vec<Hit>,
    done: bool,
    truncated: bool,
}

fn walk(id: u64, current: Arc<AtomicU64>, mut query: SearchQuery, out: Sender) {
    let root = Path::new(&query.root);
    let cloud = glib::home_dir().join("Cloud");
    query.contents &= !root.starts_with(&cloud);
    let mut batch = Results {
        id,
        items: vec![],
        done: false,
        truncated: false,
    };
    let Ok(matcher) = Matcher::new(&query) else {
        batch.done = true;
        out.send("rover.results", &batch);
        return;
    };
    if rover_lib::vaults::inside_locked(root) {
        batch.done = true;
        out.send("rover.results", &batch);
        return;
    }
    let names = if query.contents {
        query.contents = false;
        Some(Matcher::new(&query).expect("name search has no content pattern"))
    } else {
        None
    };
    let walk = WalkDir::new(root)
        .min_depth(1)
        .same_file_system(true)
        .into_iter()
        .filter_entry(|item| {
            (query.show_hidden || !item.file_name().as_encoded_bytes().starts_with(b"."))
                && !rover_lib::vaults::is_locked(item.path(), item.file_type().is_dir())
                && !ROOTS.iter().any(|r| item.path().starts_with(r))
                && (root.starts_with(&cloud) || !item.path().starts_with(&cloud))
        });
    let mut seen = 0;
    let mut last = Instant::now();
    for item in walk {
        if id != current.load(Ordering::Relaxed) {
            return;
        }
        let Ok(item) = item else { continue };
        let path = item.path();
        let name = glib::filename_display_name(item.file_name());
        let directory = item.file_type().is_dir();
        let search = if item.file_type().is_symlink() {
            names.as_ref().unwrap_or(&matcher)
        } else {
            &matcher
        };
        let Some(found) = search.find(path, &name, directory, || path.symlink_metadata().ok())
        else {
            continue;
        };
        if seen == LIMIT {
            batch.truncated = true;
            break;
        }
        seen += 1;
        let parent = path.parent().unwrap_or(root);
        batch.items.push(Hit {
            mime: if directory {
                None
            } else {
                rover_lib::named_mime_type(&name)
            },
            name: name.into(),
            uri: File::for_path(path).uri().into(),
            parent: File::for_path(parent).uri().into(),
            directory,
            path: glib::filename_display_name(parent.strip_prefix(root).unwrap_or(parent)).into(),
            thumbnail: if item.file_type().is_file()
                && !path.starts_with(&cloud)
                && path.extension().is_some_and(|s| {
                    matches!(
                        s.to_ascii_lowercase().as_encoded_bytes(),
                        b"jpg" | b"jpeg" | b"png" | b"webp" | b"svg"
                    )
                }) {
                path.to_str().map(String::from)
            } else {
                None
            },
            snippet: match found {
                Found::Name => None,
                Found::Content(s) => Some(s),
            },
        });
        if last.elapsed() > Duration::from_millis(70) {
            out.send("rover.results", &batch);
            batch.items.clear();
            last = Instant::now();
        }
    }
    batch.done = true;
    if id == current.load(Ordering::Relaxed) {
        out.send("rover.results", &batch);
    }
}

pub(super) fn worker(out: Sender) -> impl Fn(&str) {
    let current = Arc::new(AtomicU64::new(0));
    move |json| {
        current.store(0, Ordering::Relaxed);
        if let Ok((id, query)) = serde_json::from_str::<(u64, SearchQuery)>(json) {
            current.store(id, Ordering::Relaxed);
            let token = current.clone();
            let out = out.clone();
            std::thread::spawn(move || walk(id, token, query, out));
        }
    }
}
