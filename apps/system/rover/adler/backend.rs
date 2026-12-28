use std::cell::RefCell;
use std::collections::HashSet;
use std::rc::Rc;
use std::time::Duration;

use gio::glib::{self, FilenameCollationKey, UserDirectory};
use gio::prelude::*;
use gio::{
    Cancellable, File, FileInfo, FileMonitor, FileMonitorFlags, FileQueryInfoFlags, FileType,
};
use serde::Serialize;

use crate::Sender;

#[derive(Serialize)]
struct Place {
    uri: String,
    name: String,
    icon: &'static str,
}

impl Place {
    fn new(file: &File, icon: &'static str) -> Self {
        Self {
            uri: file.uri().into(),
            name: file
                .basename()
                .map(|name| glib::filename_display_name(name).into())
                .unwrap_or_default(),
            icon,
        }
    }
}

fn places() -> Vec<Place> {
    let home = glib::home_dir();
    let mut places = vec![Place::new(&File::for_path(&home), "user-home")];
    for (dir, folder, icon) in [
        (UserDirectory::Documents, "Documents", "folder-documents"),
        (UserDirectory::Downloads, "Downloads", "folder-download"),
        (UserDirectory::Pictures, "Pictures", "folder-pictures"),
        (UserDirectory::Music, "Music", "folder-music"),
        (UserDirectory::Videos, "Videos", "folder-videos"),
    ] {
        let path = glib::user_special_dir(dir).unwrap_or_else(|| home.join(folder));
        if path != home && path.is_dir() {
            places.push(Place::new(&File::for_path(path), icon));
        }
    }
    places.push(Place::new(&File::for_path("/"), "drive-harddisk"));
    places
}

#[derive(Serialize)]
struct Entry {
    uri: String,
    name: String,
    directory: bool,
    hidden: bool,
    kind: String,
    icon: &'static str,
    thumbnail: Option<String>,
    size: Option<String>,
    modified: Option<String>,
}

fn image_path(file: &File) -> Option<String> {
    file.path()?.into_os_string().into_string().ok()
}

impl Entry {
    fn new(folder: &File, info: FileInfo) -> Self {
        let file = folder.child(info.name());
        let directory = info.file_type() == FileType::Directory;
        let mime = info.attribute_string("standard::fast-content-type");
        let (icon, thumbnail) = match mime.as_deref().unwrap_or_default() {
            _ if directory => ("folder", None),
            "image/jpeg" | "image/png" | "image/webp" | "image/svg+xml"
                if info.file_type() == FileType::Regular =>
            {
                ("image-x-generic", image_path(&file))
            }
            mime if mime.starts_with("image/") => ("image-x-generic", None),
            mime if mime.starts_with("audio/") => ("audio-x-generic", None),
            mime if mime.starts_with("video/") => ("video-x-generic", None),
            "application/zip" | "application/x-tar" | "application/gzip" => {
                ("package-x-generic", None)
            }
            _ => ("text-x-generic", None),
        };
        let modified =
            glib::DateTime::from_unix_local(info.attribute_uint64("time::modified") as i64)
                .and_then(|time| time.format("%x"))
                .ok()
                .map(String::from);

        Self {
            uri: file.uri().into(),
            name: info.display_name().into(),
            directory,
            hidden: info.is_hidden(),
            kind: gio::content_type_get_description(
                mime.as_deref().unwrap_or("application/octet-stream"),
            )
            .into(),
            icon,
            thumbnail,
            size: (!directory).then(|| glib::format_size(info.size() as u64).into()),
            modified,
        }
    }
}

fn entries(folder: &File) -> Result<Vec<Entry>, glib::Error> {
    let files = folder.enumerate_children(
        "standard::name,standard::display-name,standard::type,standard::is-hidden,standard::fast-content-type,standard::size,time::modified",
        FileQueryInfoFlags::NONE,
        Cancellable::NONE,
    )?;
    let mut entries = Vec::new();
    while let Some(info) = files.next_file(Cancellable::NONE)? {
        entries.push(Entry::new(folder, info));
    }
    entries.sort_by_cached_key(|entry| (!entry.directory, FilenameCollationKey::from(&entry.name)));
    Ok(entries)
}

#[derive(Serialize)]
struct Folder {
    path: Vec<Place>,
    parent: Option<String>,
    entries: Vec<Entry>,
    error: Option<String>,
    free: Option<String>,
}

fn read(folder: &File, out: &Sender) {
    let home = File::for_path(glib::home_dir());
    let mut path = Vec::new();
    for part in std::iter::successors(Some(folder.clone()), |file| file.parent()) {
        let icon = if part.equal(&home) {
            "user-home"
        } else if part.parent().is_none() {
            "drive-harddisk"
        } else {
            "folder"
        };
        path.push(Place::new(&part, icon));
        if part.equal(&home) {
            break;
        }
    }
    path.reverse();
    let (entries, error) = match entries(folder) {
        Ok(entries) => (entries, None),
        Err(error) => (Vec::new(), Some(error.message().to_owned())),
    };
    let free = folder
        .query_filesystem_info("filesystem::free", Cancellable::NONE)
        .ok()
        .filter(|info| info.has_attribute("filesystem::free"))
        .map(|info| glib::format_size(info.attribute_uint64("filesystem::free")).into());
    out.send(
        "folder",
        &Folder {
            path,
            parent: folder.parent().map(|file| file.uri().into()),
            entries,
            error,
            free,
        },
    );
}

fn watch(folder: &File, out: &Sender) -> Option<FileMonitor> {
    let monitor = folder
        .monitor_directory(FileMonitorFlags::NONE, Cancellable::NONE)
        .ok()?;
    let changes = Rc::new(RefCell::new(HashSet::new()));
    let folder = folder.clone();
    let out = out.clone();
    monitor.connect_changed(move |monitor, file, _, _| {
        let queued = !changes.borrow().is_empty();
        changes.borrow_mut().insert(image_path(file));
        if queued {
            return;
        }
        let (monitor, folder, out, changes) = (
            monitor.clone(),
            folder.clone(),
            out.clone(),
            changes.clone(),
        );
        glib::MainContext::ref_thread_default().spawn_local(async move {
            glib::timeout_future(Duration::from_millis(150)).await;
            if !monitor.is_cancelled() {
                let changed: Vec<_> = changes.borrow_mut().drain().flatten().collect();
                out.send("invalidated", &changed);
                read(&folder, &out);
            }
        });
    });
    Some(monitor)
}

pub fn start(out: Sender) -> impl FnMut(&str, &str) + 'static {
    let mut folder = std::env::args_os()
        .nth(1)
        .map(File::for_commandline_arg)
        .unwrap_or_else(|| File::for_path(glib::home_dir()));
    out.send("places", &places());
    let mut monitor = watch(&folder, &out);
    read(&folder, &out);

    move |topic, json| {
        match topic {
            "visit" => {
                let Ok(uri) = serde_json::from_str::<String>(json) else {
                    return;
                };
                if let Some(old) = monitor.take() {
                    old.cancel();
                }
                folder = File::for_uri(&uri);
                monitor = watch(&folder, &out);
            }
            "refresh" => {}
            _ => return,
        }
        read(&folder, &out);
    }
}
