pub mod entry;
mod listing;
pub mod live;
mod open;

use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use adler::{App, Event, State, Type, command};
use gio::File;
use gio::prelude::*;
use serde::Serialize;

use entry::Entry;
use listing::{Listing, Patch};
use live::{Failure, Host, Live, News, Wake};
pub use open::{FOLDER, Open, SURVEY};

/// What is in a folder on screen, once it is known and when it was read again.
pub static LISTED: Event<Listed> = Event::new("listed");

/// What became different in a folder on screen.
pub static CHANGED: Event<Changed> = Event::new("changed");

/// The paths of files that may look different, even where their entries are the same.
pub static TOUCHED: Event<Vec<String>> = Event::new("touched");

#[derive(Serialize, Type)]
pub struct Listed {
    uri: String,
    #[specta(type = Vec<Entry>)]
    entries: Listing,
    error: Option<Failure>,
}

#[derive(Serialize, Type)]
pub struct Changed {
    uri: String,
    patch: Patch,
}

/// Tells the interface about a folder, whatever it's shown in.
pub fn report(app: &App, folder: &File, news: News) {
    let uri = folder.uri().to_string();
    match news {
        News::Waiting => {}
        News::Listed(listing) => {
            let (entries, error) = match listing {
                Ok(listing) => (listing.clone(), None),
                Err(failure) => (Listing::empty(folder), Some(failure)),
            };
            app.emit(
                &LISTED,
                Listed {
                    uri,
                    entries,
                    error,
                },
            );
        }
        News::Changed(patch) => app.emit(&CHANGED, Changed { uri, patch }),
        News::Touched(paths) => app.emit(&TOUCHED, paths),
    }
}

/// What a window lets people see beside the folder that is open.
#[derive(Clone, Copy)]
pub struct Beside {
    pub follows: fn(&File) -> bool,
    pub keeps: fn(&Entry) -> bool,
}

struct Neighbour {
    app: App,
    keeps: fn(&Entry) -> bool,
}

impl Host for Neighbour {
    fn tell(&self, folder: &File, news: News) {
        report(&self.app, folder, news);
    }

    fn keeps(&self, entry: &Entry) -> bool {
        (self.keeps)(entry)
    }
}

/// The folders on screen.
pub struct Folders {
    open: RefCell<Option<Live>>,
    shown: Rc<RefCell<File>>,
    beside: RefCell<HashMap<String, Live>>,
    rules: Beside,
}

impl Folders {
    pub fn new(shown: File, rules: Beside) -> Self {
        Self {
            open: RefCell::default(),
            shown: Rc::new(RefCell::new(shown)),
            beside: RefCell::default(),
            rules,
        }
    }

    /// The folder that was open when someone last saw it.
    pub fn current(&self) -> File {
        self.shown.borrow().clone()
    }

    /// Opens a folder the way Rover's own window does.
    pub fn visit(&self, app: &App, folder: File) {
        let host = Open::new(app.clone(), &folder, self.shown.clone());
        self.open(folder, host);
    }

    /// Opens a folder in place of the one that is open.
    pub fn open(&self, folder: File, host: impl Host) {
        self.open.replace(Some(Live::open(folder, host)));
    }

    pub fn refresh(&self) {
        self.open.borrow().iter().for_each(Live::refresh);
        self.beside.borrow().values().for_each(Live::refresh);
    }
}

/// Opens a folder.
#[command]
pub fn visit(app: App, folders: State<Folders>, uri: String) {
    folders.visit(&app, File::for_uri(&uri));
}

/// Follows these folders as well, for as long as they're among the ones asked for.
#[command]
pub fn follow_beside(app: App, folders: State<Folders>, uris: Vec<String>) {
    let Beside { follows, keeps } = folders.rules;
    let mut beside = folders.beside.borrow_mut();
    beside.retain(|uri, _| uris.contains(uri));
    for uri in uris {
        let folder = File::for_uri(&uri);
        if follows(&folder) {
            beside.entry(uri).or_insert_with(|| {
                let app = app.clone();
                Live::open(folder, Neighbour { app, keeps })
            });
        }
    }
}

/// Reads every folder on screen again.
#[command]
pub fn refresh(folders: State<Folders>) {
    folders.refresh();
}

/// Something was done in the open folder, which shows by itself where changes are announced.
#[command]
pub fn settle(folders: State<Folders>) {
    if let Some(open) = &*folders.open.borrow() {
        open.wake(Wake::Settled);
    }
}
