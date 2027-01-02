use adler::{App, Event, Launch, Topic, Type};
use gio::prelude::*;
use gio::{Cancellable, File, FileQueryInfoFlags, FileType, glib};
use serde::{Deserialize, Serialize};

use super::locations::{Place, PlaceIcon};

/// What the window was opened for, if anything.
pub static OPENED_FOR: Topic<Option<Opening>> = Topic::new("opened-for").from_setup();

/// Something else was opened while the window was there.
pub static OPENED: Event<Opening> = Event::new("opened");

#[derive(Clone, Copy, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    Open,
    Reveal,
    Properties,
}

/// Folders to show, each with what is to be picked in it.
#[derive(Serialize, Type)]
pub struct Opening {
    targets: Vec<Target>,
    mode: Mode,
}

#[derive(Serialize, Type)]
pub struct Target {
    folder: Place,
    uris: Vec<String>,
}

impl Opening {
    pub fn of(launch: &Launch) -> Option<Self> {
        let asks = |option: &str| launch.arguments.iter().any(|argument| argument == option);
        let mode = if asks("--properties") {
            Mode::Properties
        } else if asks("--reveal") {
            Mode::Reveal
        } else {
            Mode::Open
        };
        let files = launch.files.iter().map(File::for_path);
        let links = launch.links.iter().map(|link| File::for_uri(link));
        let mut targets: Vec<(File, Vec<String>)> = Vec::new();
        for file in files.chain(links) {
            let shown = mode != Mode::Open
                || (file.is_native()
                    && file.query_file_type(FileQueryInfoFlags::NONE, Cancellable::NONE)
                        == FileType::Regular);
            let folder = file
                .parent()
                .filter(|_| shown)
                .unwrap_or_else(|| file.clone());
            let index = targets
                .iter()
                .position(|(known, _)| known.equal(&folder))
                .unwrap_or_else(|| {
                    targets.push((folder, Vec::new()));
                    targets.len() - 1
                });
            if shown {
                targets[index].1.push(file.uri().into());
            }
        }
        (!targets.is_empty()).then(|| Self {
            targets: targets
                .into_iter()
                .map(|(folder, uris)| Target {
                    folder: Place::new(&folder, PlaceIcon::Folder),
                    uris,
                })
                .collect(),
            mode,
        })
    }
}

/// The tabs the window had, which it keeps itself.
#[derive(Deserialize)]
struct Tabs {
    tabs: Vec<Tab>,
    active: usize,
}

#[derive(Deserialize)]
struct Tab {
    uri: String,
}

/// The folder to start in.
pub fn first_folder(app: &App, opening: Option<&Opening>) -> File {
    if let Some(opening) = opening {
        return File::for_uri(&opening.targets[0].folder.uri);
    }
    match app.restored::<Tabs>() {
        Some(Tabs { tabs, active }) if active < tabs.len() => File::for_uri(&tabs[active].uri),
        _ => File::for_path(glib::home_dir()),
    }
}
