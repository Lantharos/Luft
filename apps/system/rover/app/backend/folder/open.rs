use std::cell::RefCell;
use std::rc::Rc;

use adler::{App, Topic, Type};
use gio::glib;
use gio::prelude::*;
use gio::{Cancellable, File};
use serde::Serialize;

use super::live::{Host, News};
use super::report;
use crate::apps::rover::backend::drives::devices;
use crate::apps::rover::backend::files::removal::has_trash;
use crate::apps::rover::backend::locations::{Place, breadcrumbs, servers};

/// The folder that is open.
pub static FOLDER: Topic<Folder> = Topic::new("folder");

/// What is known about a folder apart from its files.
pub static SURVEY: Topic<Survey> = Topic::new("survey");

#[derive(PartialEq, Serialize, Type)]
pub struct Folder {
    address: String,
    path: Vec<Place>,
    parent: Option<String>,
    /// The file it was opened for.
    reveal: Option<String>,
}

#[derive(Serialize, Type)]
pub struct Survey {
    uri: String,
    /// How much room there is.
    free: Option<String>,
    /// Whether what's deleted here is gone for good.
    trashless: bool,
}

/// What the window does for the folder that is open.
pub struct Open {
    app: App,
    wanted: File,
    shown: Rc<RefCell<File>>,
    announced: RefCell<Option<Folder>>,
}

impl Open {
    pub fn new(app: App, folder: &File, shown: Rc<RefCell<File>>) -> Self {
        Self {
            app,
            wanted: folder.clone(),
            shown,
            announced: RefCell::default(),
        }
    }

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
            self.app.send(&FOLDER, announced.insert(next));
        }
    }

    /// Finds out how much room there is, and whether what's deleted here can come back.
    fn survey(&self, folder: &File) {
        if folder.uri() == "file:///" {
            devices::announce_space(&self.app);
        }
        let (app, folder) = (self.app.clone(), folder.clone());
        adler::spawn(adler::blocking(move || {
            let free = folder
                .query_filesystem_info("filesystem::free", Cancellable::NONE)
                .ok()
                .filter(|info| info.has_attribute("filesystem::free"))
                .map(|info| {
                    glib::format_size(info.attribute_uint64("filesystem::free")).to_string()
                });
            app.send(
                &SURVEY,
                &Survey {
                    uri: folder.uri().into(),
                    free,
                    trashless: !has_trash(&folder),
                },
            );
        }));
    }
}

impl Host for Open {
    fn tell(&self, folder: &File, news: News) {
        let opens = matches!(news, News::Waiting | News::Listed(_));
        let settles = matches!(news, News::Listed(Ok(_)) | News::Changed(_));
        report(&self.app, folder, news);
        if opens {
            self.show(folder);
        }
        if settles {
            self.survey(folder);
        }
    }

    async fn connect(&self, folder: &File, cancel: &Cancellable) -> Result<(), String> {
        match servers::mount(&self.app, folder, cancel).await? {
            true => Ok(()),
            false => Err(String::new()),
        }
    }
}
