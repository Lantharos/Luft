use std::cell::RefCell;
use std::collections::HashSet;
use std::os::unix::ffi::OsStrExt;
use std::rc::Rc;
use std::time::Duration;

use gio::glib::{self, FilenameCollationKey, UserDirectory};
use gio::prelude::*;
use gio::{
    Cancellable, File, FileInfo, FileMonitor, FileMonitorFlags, FileQueryInfoFlags, FileType,
};
use serde::Serialize;

use crate::Sender;

#[path = "connections/apps.rs"]
mod apps;
#[path = "chooser/mod.rs"]
pub mod chooser;
#[path = "connections/service.rs"]
mod connections;
#[path = "files/inspect.rs"]
mod inspect;
#[path = "navigation/launch.rs"]
mod launch;
pub use launch::{activate, arguments};
#[path = "locations.rs"]
mod locations;
#[path = "files/operations.rs"]
mod operations;
mod preview;
#[path = "home/recents.rs"]
mod recents;
#[path = "search/walk.rs"]
mod search;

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
    places.push(Place::new(&File::for_uri("trash:///"), "user-trash"));
    places.push(Place::new(&File::for_path("/"), "drive-harddisk"));
    places
}

#[derive(Serialize)]
struct Trash {
    uri: String,
    root: String,
    deleted: Option<i64>,
}

impl Trash {
    fn new(target: &File, info: &FileInfo) -> Option<Self> {
        let store = target.path()?.parent()?.parent()?.to_owned();
        let root = if store == glib::user_data_dir().join("Trash") {
            String::new()
        } else {
            let mut root = store.parent()?;
            if root.ends_with(".Trash") {
                root = root.parent()?;
            }
            File::for_path(root).uri().into()
        };
        Some(Self {
            uri: target.uri().into(),
            root,
            deleted: info.deletion_date().map(|date| date.to_unix()),
        })
    }
}

/// What an entry is made from.
const ATTRIBUTES: &str = "standard::name,standard::display-name,standard::type,standard::is-hidden,standard::fast-content-type,standard::size,time::modified,standard::target-uri,trash::orig-path,trash::deletion-date";

#[derive(Serialize)]
struct Entry {
    uri: String,
    name: String,
    directory: bool,
    locked: bool,
    /// An encrypted folder that’s open, with its files showing.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    unlocked: bool,
    archive: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    look: Option<rover_lib::FolderLook>,
    hidden: bool,
    kind: String,
    #[serde(rename = "mimeType")]
    mime: Option<String>,
    icon: &'static str,
    thumbnail: Option<String>,
    size: Option<String>,
    bytes: u64,
    timestamp: u64,
    original: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    trash: Option<Trash>,
}

fn image_path(file: &File) -> Option<String> {
    file.path()?.into_os_string().into_string().ok()
}

impl Entry {
    fn new(folder: &File, info: FileInfo) -> Self {
        let item = folder.child(info.name());
        let target = info
            .attribute_string("standard::target-uri")
            .map(|s| File::for_uri(&s));
        let file = if folder.has_uri_scheme("recent") || folder.has_uri_scheme("network") {
            target.as_ref().unwrap_or(&item)
        } else {
            &item
        };
        let directory = info.file_type() == FileType::Directory;
        let locked = file
            .path()
            .is_some_and(|path| rover_lib::vaults::is_locked(&path, directory));
        let display = info.display_name();
        let name = match (locked, directory) {
            (true, true) => display.strip_suffix(".vault"),
            (true, false) => display.strip_suffix(".age"),
            (false, _) => None,
        }
        .unwrap_or(&display)
        .to_owned();
        let mime = if locked {
            Some(gio::content_type_guess(Some(&name), None::<&[u8]>).0)
        } else {
            info.attribute_string("standard::fast-content-type")
        };
        let (icon, thumbnail) = match mime.as_deref().unwrap_or_default() {
            _ if directory => ("folder", None),
            "image/jpeg" | "image/png" | "image/webp" | "image/svg+xml"
                if info.file_type() == FileType::Regular && !locked =>
            {
                (
                    "image-x-generic",
                    image_path(target.as_ref().unwrap_or(file)),
                )
            }
            mime if mime.starts_with("image/") => ("image-x-generic", None),
            mime if mime.starts_with("audio/") => ("audio-x-generic", None),
            mime if mime.starts_with("video/") => ("video-x-generic", None),
            "application/zip" | "application/x-tar" | "application/gzip" => {
                ("package-x-generic", None)
            }
            _ => ("text-x-generic", None),
        };
        let timestamp = info.attribute_uint64("time::modified");

        let original = info
            .attribute_byte_string("trash::orig-path")
            .map(|raw| File::for_path(std::ffi::OsStr::from_bytes(raw.as_bytes())));
        let location = original
            .as_ref()
            .or_else(|| folder.has_uri_scheme("recent").then_some(file))
            .and_then(|file| file.parent())
            .map(|parent| {
                if let Some(path) = parent.path()
                    && let Ok(tail) = path.strip_prefix(glib::home_dir())
                {
                    return std::path::Path::new("~")
                        .join(tail)
                        .to_string_lossy()
                        .into_owned();
                }
                parent.parse_name().into()
            });

        Self {
            uri: file.uri().into(),
            name,
            directory,
            look: if directory && !locked {
                file.path().and_then(|p| rover_lib::folder_look(&p))
            } else {
                None
            },
            locked,
            unlocked: false,
            archive: !directory && rover_lib::is_archive(&info.name()),
            hidden: info.is_hidden(),
            kind: gio::content_type_get_description(
                mime.as_deref().unwrap_or("application/octet-stream"),
            )
            .into(),
            icon,
            thumbnail,
            size: (!directory).then(|| glib::format_size(info.size() as u64).into()),
            timestamp,
            mime: mime.map(Into::into),
            bytes: info.size() as u64,
            original: original.map(|file| file.parse_name().into()),
            location,
            trash: target
                .as_ref()
                .filter(|_| folder.has_uri_scheme("trash"))
                .and_then(|target| Trash::new(target, &info)),
        }
    }
}

/// Leaves out the locked folders whose files show beside them.
fn show_unlocked(entries: &mut Vec<Entry>) {
    let unlocked: Vec<_> = rover_lib::vaults::open_folders()
        .iter()
        .map(|path| File::for_path(path).uri())
        .collect();
    if unlocked.is_empty() {
        return;
    }
    let open = |uri: &str| unlocked.iter().any(|folder| folder == uri);
    entries.retain_mut(|entry| {
        entry.unlocked = open(&entry.uri);
        !entry.uri.strip_suffix(".vault").is_some_and(open)
    });
}

fn entries(folder: &File) -> Result<Vec<Entry>, glib::Error> {
    if folder
        .path()
        .is_some_and(|p| rover_lib::vaults::inside_locked(&p))
    {
        return Err(glib::Error::new(
            gio::IOErrorEnum::PermissionDenied,
            &luft_i18n::t!(crate::l10n::L10N, "rover-chooser-confined"),
        ));
    }
    let files =
        folder.enumerate_children(ATTRIBUTES, FileQueryInfoFlags::NONE, Cancellable::NONE)?;
    let mut entries = Vec::new();
    while let Some(info) = files.next_file(Cancellable::NONE)? {
        entries.push(Entry::new(folder, info));
    }
    show_unlocked(&mut entries);
    if folder.has_uri_scheme("trash") {
        entries.sort_by_key(|entry| {
            std::cmp::Reverse(entry.trash.as_ref().and_then(|trash| trash.deleted))
        });
    } else if folder.has_uri_scheme("recent") {
        entries.sort_by_key(|entry| std::cmp::Reverse(entry.timestamp));
    } else {
        entries.sort_by_cached_key(|entry| {
            (!entry.directory, FilenameCollationKey::from(&entry.name))
        });
    }
    Ok(entries)
}

#[derive(Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "lowercase")]
enum FolderError {
    Denied,
    Missing,
    Other(String),
}

impl From<glib::Error> for FolderError {
    fn from(error: glib::Error) -> Self {
        match error.kind::<gio::IOErrorEnum>() {
            Some(gio::IOErrorEnum::PermissionDenied) => Self::Denied,
            Some(gio::IOErrorEnum::NotFound) => Self::Missing,
            _ => Self::Other(error.message().to_owned()),
        }
    }
}

#[derive(Serialize)]
struct Folder {
    address: String,
    path: Vec<Place>,
    parent: Option<String>,
    entries: Vec<Entry>,
    error: Option<FolderError>,
    free: Option<String>,
    trashless: bool,
}

fn breadcrumbs(folder: &File, root: Option<&File>) -> Vec<Place> {
    let home = File::for_path(glib::home_dir());
    let mut path = Vec::new();
    for part in std::iter::successors(Some(folder.clone()), |file| file.parent()) {
        let icon = if part.equal(&home) {
            "user-home"
        } else if part.has_uri_scheme("trash") {
            "user-trash"
        } else if part.has_uri_scheme("recent") {
            "document-open-recent"
        } else if part.has_uri_scheme("network") {
            "network-workgroup"
        } else if part.parent().is_none() && part.is_native() {
            "drive-harddisk"
        } else {
            "folder"
        };
        path.push(Place::new(&part, icon));
        if part.equal(&home) || root.is_some_and(|root| part.equal(root)) {
            break;
        }
    }
    path.reverse();
    path
}

fn read(folder: &File, out: &Sender) {
    let (entries, error) = match entries(folder) {
        Ok(entries) => (entries, None),
        Err(error) => (Vec::new(), Some(error.into())),
    };
    let free = if folder.uri() == "file:///" {
        locations::system_space(out)
    } else {
        folder
            .query_filesystem_info("filesystem::free", Cancellable::NONE)
            .ok()
            .filter(|info| info.has_attribute("filesystem::free"))
            .map(|info| glib::format_size(info.attribute_uint64("filesystem::free")).into())
    };
    out.send(
        "folder",
        &Folder {
            address: folder.parse_name().into(),
            path: breadcrumbs(folder, None),
            parent: folder.parent().map(|file| file.uri().into()),
            entries,
            error,
            free,
            trashless: !operations::has_trash(folder),
        },
    );
}

fn watch(folder: &File, out: &Sender) -> Option<FileMonitor> {
    if folder
        .path()
        .is_some_and(|p| rover_lib::vaults::inside_locked(&p))
    {
        return None;
    }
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

pub fn start(out: Sender, args: Vec<String>) -> impl FnMut(&str, &str) + 'static {
    let mut folder = launch::initial(&out, args);
    out.send("places", &places());
    let mut monitor = watch(&folder, &out);
    read(&folder, &out);

    apps::watch(out.clone());
    let mut locations = locations::watch(out.clone());
    let search = search::worker(out.clone());
    let mut preview = preview::worker(out.clone());
    let mut recents = recents::worker(out.clone());
    let mut connections = connections::worker(out.clone());
    let mut operations = operations::worker(out.clone());
    let mut measure = inspect::measurements(out.clone());
    move |topic, json| {
        if apps::request(topic, json, &out)
            || connections(topic, json, &folder)
            || locations(topic, json, &folder)
            || operations(topic, json, &folder)
        {
            return;
        }
        match topic {
            "rover.terminal" => {
                if let Ok(uri) = serde_json::from_str::<String>(json)
                    && let Some(path) = File::for_uri(&uri).path()
                    && !rover_lib::vaults::inside_locked(&path)
                    && let Err(error) = rover_lib::open_terminal(&path.to_string_lossy(), None)
                {
                    out.send("rover.locationError", &[error]);
                }
                return;
            }
            "rover.search" => return search(json),
            "rover.recents" => return recents(json),
            "rover.paths" => {
                if let Ok(uris) = serde_json::from_str::<Vec<String>>(json) {
                    let paths: Vec<String> = uris
                        .iter()
                        .map(|uri| File::for_uri(uri).parse_name().into())
                        .collect();
                    out.send("rover.paths", &paths);
                }
                return;
            }
            "rover.preview" => return preview(json),
            "rover.usage" => return inspect::usage(out.clone(), json),
            "rover.measure" => return measure(json),
            "rover.allow" => return inspect::program(&out, json, &folder),
            "rover.inspect" => return inspect::request(out.clone(), json),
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
