use gio::{Cancellable, File, FileQueryInfoFlags, FileType, glib, prelude::*};
use serde::Serialize;
use std::path::Path;

use super::Sender;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Sample {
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
        && !rover_lib::vaults::inside_locked(dir)
        && !rover_lib::vaults::is_locked(dir, true)
}

pub(super) fn count(path: &str) -> Option<[usize; 2]> {
    let entries = readable(path).then(|| std::fs::read_dir(path).ok())??;
    let mut items = [0; 2];
    for entry in entries.flatten() {
        let hidden = entry.file_name().as_encoded_bytes().starts_with(b".");
        items[usize::from(hidden)] += 1;
    }
    Some(items)
}

pub(super) fn samples(path: &str) -> Vec<Sample> {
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
            || rover_lib::vaults::is_locked(&name, false)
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

pub(super) fn worker<T: Serialize + Send + 'static>(
    out: Sender,
    topic: &'static str,
    look: fn(&str) -> T,
) -> impl FnMut(Vec<String>) {
    let mut job: Option<glib::JoinHandle<()>> = None;
    move |paths| {
        if let Some(task) = job.take() {
            task.abort();
        }
        if paths.is_empty() {
            return;
        }
        let out = out.clone();
        job = Some(
            glib::MainContext::ref_thread_default().spawn_local(async move {
                for path in paths {
                    if let Ok(result) = gio::spawn_blocking(move || {
                        let found = look(&path);
                        (path, found)
                    })
                    .await
                    {
                        out.send(topic, &result);
                    }
                }
            }),
        );
    }
}
