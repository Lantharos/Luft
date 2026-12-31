use std::cell::{Cell, RefCell};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::rc::Rc;

use gio::File;
use gio::prelude::*;
use rover_lib::chooser_confinement;
use serde::Serialize;

use super::super::folder::{Entry, Host, News, report};
use super::super::{Place, breadcrumbs};
use super::{allowed, writable};
use crate::Sender;

/// The files used lately, which can be picked wherever they are.
pub type Recent = Rc<RefCell<HashSet<PathBuf>>>;

#[derive(Serialize)]
struct Folder {
    uri: String,
    address: String,
    parent: Option<Place>,
    trail: Vec<Place>,
    writable: bool,
}

/// The folder files are picked from.
pub struct Open {
    out: Sender,
    folder: Folder,
    recent: Option<Recent>,
    shown: Cell<bool>,
}

impl Open {
    pub fn folder(out: Sender, folder: &File, path: &Path) -> Self {
        let root = chooser_confinement().root().map(File::for_path);
        Self {
            out,
            folder: Folder {
                uri: folder.uri().into(),
                address: folder.parse_name().into(),
                parent: path
                    .parent()
                    .filter(|parent| allowed(parent))
                    .map(|parent| Place::new(&File::for_path(parent), "folder")),
                trail: breadcrumbs(folder, root.as_ref()),
                writable: writable(path),
            },
            recent: None,
            shown: Cell::new(false),
        }
    }

    pub fn recent(out: Sender, folder: &File, recent: Recent) -> Self {
        Self {
            out,
            folder: Folder {
                uri: folder.uri().into(),
                address: String::new(),
                parent: None,
                trail: breadcrumbs(folder, None),
                writable: false,
            },
            recent: Some(recent),
            shown: Cell::new(false),
        }
    }
}

fn path(entry: &Entry) -> Option<PathBuf> {
    File::for_uri(&entry.uri).path()
}

fn pickable(entry: &Entry) -> bool {
    !entry.locked
        && (chooser_confinement().root().is_none()
            || path(entry).is_some_and(|path| chooser_confinement().allows(&path)))
}

impl Host for Open {
    fn tell(&self, folder: &File, news: News) {
        if let (Some(recent), News::Listed(Ok(listing))) = (&self.recent, &news) {
            recent.replace(listing.entries().filter_map(path).collect());
        }
        let opens = matches!(news, News::Waiting | News::Listed(_));
        report(&self.out, folder, news);
        if opens && !self.shown.replace(true) {
            self.out.send("chooser.folder", &self.folder);
        }
    }

    fn keeps(&self, entry: &Entry) -> bool {
        pickable(entry) && (self.recent.is_none() || path(entry).is_some_and(|path| allowed(&path)))
    }
}

/// A folder on the way to the one files are picked from, or the one that would come next.
pub struct Beside(pub Sender);

impl Host for Beside {
    fn tell(&self, folder: &File, news: News) {
        report(&self.0, folder, news);
    }

    fn keeps(&self, entry: &Entry) -> bool {
        pickable(entry)
    }
}
