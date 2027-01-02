use std::ffi::OsStr;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

use adler::Type;
use gio::glib;
use gio::prelude::*;
use gio::{File, FileInfo, FileType};
use rover_lib::FolderLook;
use serde::Serialize;

use crate::apps::rover::backend::locations::PlaceIcon;

/// Where something in the trash is kept.
#[derive(Clone, PartialEq, Serialize, Type)]
pub struct Trash {
    uri: String,
    /// The drive it was deleted from, or nothing for the one with the home folder.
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
pub const ATTRIBUTES: &str = "standard::name,standard::display-name,standard::type,standard::is-hidden,standard::fast-content-type,standard::size,time::modified,standard::target-uri,trash::orig-path,trash::deletion-date";

/// A file or folder.
#[derive(Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub uri: String,
    pub name: String,
    pub icon: PlaceIcon,
    pub directory: bool,
    pub locked: bool,
    /// An encrypted folder that’s open, with its files showing.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub unlocked: bool,
    archive: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    look: Option<FolderLook>,
    pub hidden: bool,
    kind: String,
    mime_type: Option<String>,
    thumbnail: Option<String>,
    size: Option<String>,
    bytes: u64,
    pub timestamp: u64,
    original: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    trash: Option<Trash>,
}

pub(super) fn image_path(file: &File) -> Option<String> {
    file.path()?.into_os_string().into_string().ok()
}

impl Entry {
    pub fn deleted(&self) -> Option<i64> {
        self.trash.as_ref()?.deleted
    }

    pub fn new(folder: &File, info: FileInfo) -> Self {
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
            _ if directory => (PlaceIcon::Folder, None),
            "image/jpeg" | "image/png" | "image/webp" | "image/svg+xml"
                if info.file_type() == FileType::Regular && !locked =>
            {
                (
                    PlaceIcon::ImageXGeneric,
                    image_path(target.as_ref().unwrap_or(file)),
                )
            }
            mime if mime.starts_with("image/") => (PlaceIcon::ImageXGeneric, None),
            mime if mime.starts_with("audio/") => (PlaceIcon::AudioXGeneric, None),
            mime if mime.starts_with("video/") => (PlaceIcon::VideoXGeneric, None),
            "application/zip" | "application/x-tar" | "application/gzip" => {
                (PlaceIcon::PackageXGeneric, None)
            }
            _ => (PlaceIcon::TextXGeneric, None),
        };
        let timestamp = info.attribute_uint64("time::modified");

        let original = info
            .attribute_byte_string("trash::orig-path")
            .map(|raw| File::for_path(OsStr::from_bytes(raw.as_bytes())));
        let location = original
            .as_ref()
            .or_else(|| folder.has_uri_scheme("recent").then_some(file))
            .and_then(|file| file.parent())
            .map(|parent| {
                if let Some(path) = parent.path()
                    && let Ok(tail) = path.strip_prefix(glib::home_dir())
                {
                    return Path::new("~").join(tail).to_string_lossy().into_owned();
                }
                parent.parse_name().into()
            });

        Self {
            uri: file.uri().into(),
            name,
            icon,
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
            thumbnail,
            size: (!directory).then(|| glib::format_size(info.size() as u64).into()),
            timestamp,
            mime_type: mime.map(Into::into),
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
