pub mod recents;
pub mod servers;
pub mod settings;
pub mod sidebar;

use adler::{Topic, Type, command};
use gio::File;
use gio::glib::{self, UserDirectory};
use gio::prelude::*;
use serde::Serialize;

use super::drives;

/// The folders everyone has, and the trash.
pub static PLACES: Topic<[Place]> = Topic::new("places").from_setup();

/// What folders, drives and files are drawn with.
#[derive(Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum PlaceIcon {
    Folder,
    FolderDocuments,
    FolderDownload,
    FolderMusic,
    FolderPictures,
    FolderVideos,
    UserHome,
    UserTrash,
    DocumentOpenRecent,
    DriveHarddisk,
    MediaRemovable,
    NetworkWorkgroup,
    Server,
    Cloud,
    LockOpen,
    Smartphone,
    Camera,
    TextXGeneric,
    ImageXGeneric,
    AudioXGeneric,
    VideoXGeneric,
    PackageXGeneric,
}

#[derive(Clone, PartialEq, Serialize, Type)]
pub struct Place {
    pub uri: String,
    pub name: String,
    pub icon: PlaceIcon,
}

impl Place {
    pub fn new(file: &File, icon: PlaceIcon) -> Self {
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

pub fn places() -> Vec<Place> {
    let home = glib::home_dir();
    let mut places = vec![Place::new(&File::for_path(&home), PlaceIcon::UserHome)];
    for (dir, folder, icon) in [
        (
            UserDirectory::Documents,
            "Documents",
            PlaceIcon::FolderDocuments,
        ),
        (
            UserDirectory::Downloads,
            "Downloads",
            PlaceIcon::FolderDownload,
        ),
        (
            UserDirectory::Pictures,
            "Pictures",
            PlaceIcon::FolderPictures,
        ),
        (UserDirectory::Music, "Music", PlaceIcon::FolderMusic),
        (UserDirectory::Videos, "Videos", PlaceIcon::FolderVideos),
    ] {
        let path = glib::user_special_dir(dir).unwrap_or_else(|| home.join(folder));
        if path != home && path.is_dir() {
            places.push(Place::new(&File::for_path(path), icon));
        }
    }
    places.push(Place::new(
        &File::for_uri("trash:///"),
        PlaceIcon::UserTrash,
    ));
    places.push(Place::new(&File::for_path("/"), PlaceIcon::DriveHarddisk));
    places
}

/// The folders on the way to one, from home, the top of a drive or `root`.
pub fn breadcrumbs(folder: &File, root: Option<&File>) -> Vec<Place> {
    let home = File::for_path(glib::home_dir());
    let mut path = Vec::new();
    for part in std::iter::successors(Some(folder.clone()), |file| file.parent()) {
        let icon = if part.equal(&home) {
            PlaceIcon::UserHome
        } else if part.has_uri_scheme("trash") {
            PlaceIcon::UserTrash
        } else if part.has_uri_scheme("recent") {
            PlaceIcon::DocumentOpenRecent
        } else if part.has_uri_scheme("network") {
            PlaceIcon::NetworkWorkgroup
        } else if part.parent().is_none() && part.is_native() {
            PlaceIcon::DriveHarddisk
        } else {
            PlaceIcon::Folder
        };
        path.push(if icon == PlaceIcon::Folder && part.parent().is_none() {
            drives::devices::server(&part)
        } else {
            Place::new(&part, icon)
        });
        if part.equal(&home) || root.is_some_and(|root| part.equal(root)) {
            break;
        }
    }
    path.reverse();
    path
}

/// Where a typed address leads, from a folder.
pub fn at(base: &str, address: &str) -> File {
    if address == "~" || address.starts_with("~/") {
        File::for_path(glib::home_dir())
            .resolve_relative_path(address.trim_start_matches('~').trim_start_matches('/'))
    } else if address.starts_with('/') || address.contains("://") {
        File::for_commandline_arg(address)
    } else {
        File::for_uri(base).resolve_relative_path(address)
    }
}

/// The names of the folders in the folder a typed address leads to, for completing it.
#[command]
pub async fn folders_in(base: String, address: String) -> Vec<String> {
    let folder = at(&base, &address);
    adler::blocking(move || {
        let path = folder.path()?;
        if !rover_lib::chooser_confinement().allows(&path)
            || rover_lib::vaults::inside_locked(&path)
        {
            return None;
        }
        rover_lib::list_folders(path.into_os_string().into_string().ok()?).ok()
    })
    .await
    .unwrap_or_default()
}

/// The addresses of files as people write them.
#[command]
pub fn paths(uris: Vec<String>) -> Vec<String> {
    uris.iter()
        .map(|uri| File::for_uri(uri).parse_name().into())
        .collect()
}
