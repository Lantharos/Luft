use std::cell::{Cell, RefCell};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::rc::Rc;

use adler::{App, Topic, Type};
use gio::File;
use gio::prelude::*;
use rover_lib::chooser_confinement;
use serde::Serialize;

use super::{allowed, writable};
use crate::apps::rover::backend::folder::entry::Entry;
use crate::apps::rover::backend::folder::live::{Host, News};
use crate::apps::rover::backend::folder::{Beside, report};
use crate::apps::rover::backend::locations::{Place, PlaceIcon, breadcrumbs};

/// The folder files are picked from.
pub static PICKED_FROM: Topic<Folder> = Topic::new("picked-from");

/// The files used lately, which can be picked wherever they are.
pub type Recent = Rc<RefCell<HashSet<PathBuf>>>;

#[derive(Serialize, Type)]
pub struct Folder {
    uri: String,
    address: String,
    parent: Option<Place>,
    trail: Vec<Place>,
    writable: bool,
}

pub struct Open {
    app: App,
    folder: Folder,
    recent: Option<Recent>,
    shown: Cell<bool>,
}

impl Open {
    pub fn folder(app: App, folder: &File, path: &Path) -> Self {
        let root = chooser_confinement().root().map(File::for_path);
        Self {
            app,
            folder: Folder {
                uri: folder.uri().into(),
                address: folder.parse_name().into(),
                parent: path
                    .parent()
                    .filter(|parent| allowed(parent))
                    .map(|parent| Place::new(&File::for_path(parent), PlaceIcon::Folder)),
                trail: breadcrumbs(folder, root.as_ref()),
                writable: writable(path),
            },
            recent: None,
            shown: Cell::new(false),
        }
    }

    pub fn recent(app: App, folder: &File, recent: Recent) -> Self {
        Self {
            app,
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

/// What can be seen of the folders on the way to the open one, and of the one that would come next.
pub const BESIDE: Beside = Beside {
    follows: |folder| folder.path().is_some_and(|path| allowed(&path)),
    keeps: pickable,
};

impl Host for Open {
    fn tell(&self, folder: &File, news: News) {
        if let (Some(recent), News::Listed(Ok(listing))) = (&self.recent, &news) {
            recent.replace(listing.entries().filter_map(path).collect());
        }
        let opens = matches!(news, News::Waiting | News::Listed(_));
        report(&self.app, folder, news);
        if opens && !self.shown.replace(true) {
            self.app.send(&PICKED_FROM, &self.folder);
        }
    }

    fn keeps(&self, entry: &Entry) -> bool {
        pickable(entry) && (self.recent.is_none() || path(entry).is_some_and(|path| allowed(&path)))
    }
}
