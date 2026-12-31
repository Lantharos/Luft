mod entry;
mod listing;
mod live;

use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use gio::glib;
use gio::prelude::*;
use gio::{Cancellable, File};
use serde::Serialize;
use serde_json::json;

use super::{Place, breadcrumbs, locations, operations};
use crate::Sender;
pub(super) use entry::{ATTRIBUTES, Entry};
use live::Wake;
pub(super) use live::{Host, Live, News};

#[derive(PartialEq, Serialize)]
struct Folder {
    address: String,
    path: Vec<Place>,
    parent: Option<String>,
    /// The file it was opened for.
    reveal: Option<String>,
}

/// Tells the interface about a folder, whatever it's shown in.
pub(super) fn report(out: &Sender, folder: &File, news: News) {
    let uri = folder.uri();
    match news {
        News::Waiting => {}
        News::Listed(Ok(listing)) => {
            out.send(
                "folder.listed",
                &json!({"uri": uri.as_str(), "entries": listing}),
            );
        }
        News::Listed(Err(failure)) => out.send(
            "folder.listed",
            &json!({"uri": uri.as_str(), "entries": [], "error": failure}),
        ),
        News::Changed(patch) => out.send("folder.changed", &(uri.as_str(), patch)),
        News::Touched(paths) => out.send("invalidated", &paths),
    }
}

/// The folder that is open.
struct Open {
    out: Sender,
    wanted: File,
    shown: Rc<RefCell<File>>,
    announced: RefCell<Option<Folder>>,
}

impl Open {
    fn show(&self, folder: &File) {
        self.shown.replace(folder.clone());
        let next = Folder {
            address: folder.parse_name().into(),
            path: breadcrumbs(folder, None),
            parent: folder.parent().map(|file| file.uri().into()),
            reveal: (!folder.equal(&self.wanted)).then(|| self.wanted.uri().into()),
        };
        let mut announced = self.announced.borrow_mut();
        if announced.as_ref() != Some(&next) {
            self.out.send("folder", announced.insert(next));
        }
    }

    /// Finds out how much room there is, and whether what's deleted here can come back.
    fn survey(&self, folder: &File) {
        if folder.uri() == "file:///" {
            locations::system_space(&self.out);
        }
        let (out, folder) = (self.out.clone(), folder.clone());
        gio::spawn_blocking(move || {
            let free = folder
                .query_filesystem_info("filesystem::free", Cancellable::NONE)
                .ok()
                .filter(|info| info.has_attribute("filesystem::free"))
                .map(|info| {
                    glib::format_size(info.attribute_uint64("filesystem::free")).to_string()
                });
            out.send(
                "folder.survey",
                &json!({
                    "uri": folder.uri().as_str(),
                    "free": free,
                    "trashless": !operations::has_trash(&folder),
                }),
            );
        });
    }
}

impl Host for Open {
    fn tell(&self, folder: &File, news: News) {
        let opens = matches!(news, News::Waiting | News::Listed(_));
        let settles = matches!(news, News::Listed(Ok(_)) | News::Changed(_));
        report(&self.out, folder, news);
        if opens {
            self.show(folder);
        }
        if settles {
            self.survey(folder);
        }
    }

    async fn connect(&self, folder: &File, cancel: &Cancellable) -> Result<(), String> {
        locations::connect(&self.out, folder, cancel).await
    }
}

/// A folder beside the one that is open.
struct Beside(Sender);

impl Host for Beside {
    fn tell(&self, folder: &File, news: News) {
        report(&self.0, folder, news);
    }
}

/// Folders that are followed for as long as they're wanted.
#[derive(Default)]
pub(super) struct Neighbours(HashMap<String, Live>);

impl Neighbours {
    pub fn keep<H: Host>(&mut self, uris: Vec<String>, host: impl Fn() -> H) {
        self.0.retain(|uri, _| uris.contains(uri));
        for uri in uris {
            self.0
                .entry(uri)
                .or_insert_with_key(|uri| Live::open(File::for_uri(uri), host()));
        }
    }

    pub fn refresh(&self) {
        self.0.values().for_each(Live::refresh);
    }
}

/// The folders on screen.
pub(super) struct Folders {
    out: Sender,
    shown: Rc<RefCell<File>>,
    open: Live,
    beside: Neighbours,
}

impl Folders {
    pub fn new(out: Sender, folder: File) -> Self {
        let shown = Rc::new(RefCell::new(folder.clone()));
        Self {
            open: open(&out, &shown, folder),
            out,
            shown,
            beside: Neighbours::default(),
        }
    }

    /// The folder that was open when someone last saw it.
    pub fn current(&self) -> File {
        self.shown.borrow().clone()
    }

    /// Answers to what concerns the folders themselves.
    pub fn request(&mut self, topic: &str, json: &str) -> bool {
        match topic {
            "visit" => {
                if let Ok(uri) = serde_json::from_str::<String>(json) {
                    self.open = open(&self.out, &self.shown, File::for_uri(&uri));
                }
            }
            "folder.beside" => {
                if let Ok(uris) = serde_json::from_str::<Vec<String>>(json) {
                    self.beside.keep(uris, || Beside(self.out.clone()));
                }
            }
            "folder.refresh" => {
                self.open.refresh();
                self.beside.refresh();
            }
            "folder.settled" => self.open.wake(Wake::Settled),
            _ => return false,
        }
        true
    }
}

fn open(out: &Sender, shown: &Rc<RefCell<File>>, folder: File) -> Live {
    let host = Open {
        out: out.clone(),
        wanted: folder.clone(),
        shown: shown.clone(),
        announced: RefCell::default(),
    };
    Live::open(folder, host)
}
