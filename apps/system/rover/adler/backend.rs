use gio::File;
use gio::glib::{self, UserDirectory};
use gio::prelude::*;
use serde::Serialize;

use crate::Sender;

#[path = "connections/apps.rs"]
mod apps;
#[path = "chooser/mod.rs"]
pub mod chooser;
#[path = "connections/service.rs"]
mod connections;
mod folder;
use folder::{ATTRIBUTES, Entry, Folders};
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

#[derive(PartialEq, Serialize)]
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
        let mut place = Place::new(&part, icon);
        if icon == "folder" && part.parent().is_none() {
            place = locations::server(&part);
        }
        path.push(place);
        if part.equal(&home) || root.is_some_and(|root| part.equal(root)) {
            break;
        }
    }
    path.reverse();
    path
}

pub fn start(out: Sender, args: Vec<String>) -> impl FnMut(&str, &str) + 'static {
    let folder = launch::initial(&out, args);
    out.send("places", &places());
    let mut folders = Folders::new(out.clone(), folder);

    let applications = apps::watch(out.clone());
    let mut locations = locations::watch(out.clone());
    let search = search::worker(out.clone());
    let mut preview = preview::worker(out.clone());
    let mut recents = recents::worker(out.clone());
    let mut connections = connections::worker(out.clone());
    let mut operations = operations::worker(out.clone());
    let mut measure = inspect::measurements(out.clone());
    move |topic, json| {
        let _applications = &applications;
        let folder = folders.current();
        if apps::request(topic, json, &out)
            || folders.request(topic, json)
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
            }
            "rover.search" => search(json),
            "rover.recents" => recents(json),
            "rover.paths" => {
                if let Ok(uris) = serde_json::from_str::<Vec<String>>(json) {
                    let paths: Vec<String> = uris
                        .iter()
                        .map(|uri| File::for_uri(uri).parse_name().into())
                        .collect();
                    out.send("rover.paths", &paths);
                }
            }
            "rover.preview" => preview(json),
            "rover.usage" => inspect::usage(out.clone(), json),
            "rover.measure" => measure(json),
            "rover.allow" => inspect::program(&out, json, &folder),
            "rover.inspect" => inspect::request(out.clone(), json),
            _ => {}
        }
    }
}
