use std::path::Path;

use adler::{App, Event, State, Type, command};
use gio::{Cancellable, File, FileQueryInfoFlags, FileType, prelude::*};
use rover_lib::vaults;
use serde::Serialize;

use super::super::Latest;

/// Files to show on a folder, by its path.
pub static SAMPLES: Event<(String, Vec<Sample>)> = Event::new("samples");

/// How many items a folder shows, and how many more it hides, by its path. Nothing where that would
/// take too long to find out.
pub static COUNTED: Event<(String, Option<[usize; 2]>)> = Event::new("counted");

/// A file on the picture of a folder.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Sample {
    name: String,
    uri: String,
    mime_type: Option<String>,
    timestamp: u64,
}

fn readable(path: &str) -> bool {
    let dir = Path::new(path);
    dir.is_absolute()
        && !rover_lib::is_cloud(path)
        && !rover_lib::servers::is_remote(path)
        && rover_lib::chooser_confinement().allows(dir)
        && dir.symlink_metadata().is_ok_and(|meta| meta.is_dir())
        && !vaults::inside_locked(dir)
        && !vaults::is_locked(dir, true)
}

fn count(path: &str) -> Option<[usize; 2]> {
    let entries = readable(path).then(|| std::fs::read_dir(path).ok())??;
    let mut items = [0; 2];
    for entry in entries.flatten() {
        let hidden = entry.file_name().as_encoded_bytes().starts_with(b".");
        items[usize::from(hidden)] += 1;
    }
    Some(items)
}

fn samples(path: &str) -> Vec<Sample> {
    if !readable(path) {
        return Vec::new();
    }
    let folder = File::for_path(path);
    let Ok(files) = folder.enumerate_children(
        "standard::name,standard::type,standard::is-hidden,standard::fast-content-type,time::modified",
        FileQueryInfoFlags::NOFOLLOW_SYMLINKS,
        Cancellable::NONE,
    ) else {
        return Vec::new();
    };
    let mut items = Vec::new();
    for info in files.take(24).flatten() {
        let name = info.name();
        if info.is_hidden()
            || info.file_type() != FileType::Regular
            || vaults::is_locked(&name, false)
        {
            continue;
        }
        items.push(Sample {
            uri: folder.child(&name).uri().into(),
            name: name.to_string_lossy().into_owned(),
            mime_type: info
                .attribute_string("standard::fast-content-type")
                .map(String::from),
            timestamp: info.attribute_uint64("time::modified"),
        });
    }
    items.sort_by_key(|item| {
        let mime = item.mime_type.as_deref().unwrap_or_default();
        let visual =
            mime.starts_with("image/") || mime.starts_with("video/") || mime == "application/pdf";
        (!visual, std::cmp::Reverse(item.timestamp))
    });
    items.truncate(3);
    items
}

#[derive(Default)]
pub struct Folders {
    sampling: Latest,
    counting: Latest,
}

/// Looks at folders one after the other, away from the app's own thread.
async fn each<T: Send + 'static>(
    paths: Vec<String>,
    look: fn(&str) -> T,
    tell: impl Fn((String, T)),
) {
    for path in paths {
        tell(
            adler::blocking(move || {
                let found = look(&path);
                (path, found)
            })
            .await,
        );
    }
}

/// Looks for files to show on folders, instead of on the ones asked for before.
#[command]
pub fn sample_folders(app: App, folders: State<Folders>, paths: Vec<String>) {
    folders.sampling.run(each(paths, samples, move |found| {
        app.emit(&SAMPLES, found);
    }));
}

/// Counts what is in folders, instead of in the ones asked for before.
#[command]
pub fn count_folders(app: App, folders: State<Folders>, paths: Vec<String>) {
    folders.counting.run(each(paths, count, move |found| {
        app.emit(&COUNTED, found);
    }));
}
