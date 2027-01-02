use adler::{App, State, Topic, Type, command};
use gio::{Cancellable, File, FileQueryInfoFlags, prelude::*};
use luft_i18n::t;
use rover_lib::{FolderLook, vaults};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::settings::Settings;
use super::{Place, PlaceIcon};
use crate::apps::rover::L10N;
use crate::apps::rover::backend::folder::entry::{ATTRIBUTES, Entry};

/// What the sidebar shows above the drives.
pub static SIDEBAR: Topic<Sidebar> = Topic::new("sidebar").from_setup();

const PLACES: [&str; 8] = [
    "home",
    "recent",
    "documents",
    "downloads",
    "music",
    "pictures",
    "videos",
    "trash",
];

/// Something people put in the sidebar.
#[derive(Serialize, Type)]
pub struct Pin {
    key: String,
    #[serde(flatten)]
    place: Place,
    directory: bool,
    locked: bool,
    look: Option<FolderLook>,
}

#[derive(Serialize, Type)]
pub struct Sidebar {
    /// Everything in it, in order: the name of a place, or the key of a pin.
    keys: Vec<String>,
    pins: Vec<Pin>,
}

fn defaults() -> Vec<Value> {
    PLACES
        .map(|place| json!({"kind":"place","place":place}))
        .into()
}

fn key(entry: &Value) -> Option<&str> {
    match entry["kind"].as_str()? {
        "place" => entry["place"].as_str(),
        "pinned" => entry["path"].as_str(),
        _ => None,
    }
}

/// Something pinned is known by its path, or by its address when it's on a server.
fn at(id: &str) -> File {
    if id.contains("://") {
        File::for_uri(id)
    } else {
        File::for_path(id)
    }
}

fn pin(entry: &Value) -> Option<Pin> {
    let id = entry["path"].as_str()?;
    let file = at(id);
    let directory = entry["isDir"] == true;
    let icon = if directory {
        PlaceIcon::Folder
    } else {
        PlaceIcon::TextXGeneric
    };
    let mut place = Place::new(&file, icon);
    if let Some(name) = entry["name"].as_str() {
        place.name = name.to_owned();
    }
    Some(Pin {
        key: id.to_owned(),
        place,
        directory,
        locked: !directory
            && file
                .path()
                .is_some_and(|path| vaults::is_locked(&path, false)),
        look: if directory {
            file.path().and_then(|path| rover_lib::folder_look(&path))
        } else {
            None
        },
    })
}

/// Whether a file, by its path, is in the sidebar.
pub fn has_file(settings: &Value, path: &str) -> bool {
    settings["sidebar"].as_array().is_some_and(|items| {
        items
            .iter()
            .any(|item| item["kind"] == "pinned" && item["isDir"] == false && item["path"] == path)
    })
}

pub fn announce(app: &App, settings: &Value) {
    let fallback;
    let entries = match settings["sidebar"].as_array() {
        Some(entries) => entries,
        None => {
            fallback = defaults();
            &fallback
        }
    };
    app.send(
        &SIDEBAR,
        &Sidebar {
            keys: entries.iter().filter_map(key).map(str::to_owned).collect(),
            pins: entries.iter().filter_map(pin).collect(),
        },
    );
}

#[derive(Deserialize, Type)]
#[serde(tag = "action", rename_all = "camelCase")]
pub enum Edit {
    Remove {
        key: String,
    },
    /// Brings back one of the places everyone has.
    Show {
        key: String,
    },
    Move {
        key: String,
        before: Option<String>,
    },
    Add {
        uris: Vec<String>,
    },
}

fn add(entries: &mut Vec<Value>, uri: &str, toggle: bool) {
    let file = File::for_uri(uri);
    let Some(path) = file.path() else { return };
    let id = if file.is_native() {
        match path.to_str() {
            Some(path) => path.to_owned(),
            None => return,
        }
    } else {
        file.uri().into()
    };
    if let Some(i) = entries.iter().position(|item| key(item) == Some(&id)) {
        if toggle {
            entries.remove(i);
        }
        return;
    }
    if vaults::inside_locked(&path) {
        return;
    }
    let Ok(metadata) = std::fs::metadata(&path) else {
        return;
    };
    let name = Place::new(&file, PlaceIcon::Folder).name;
    entries
        .push(json!({"kind":"pinned","name":name,"path":id,"isDir":metadata.is_dir(),"icon":null}));
}

impl Edit {
    fn apply(self, entries: &mut Vec<Value>) {
        match self {
            Self::Remove { key: id } => entries.retain(|item| key(item) != Some(&id)),
            Self::Show { key: id } => {
                let Some(index) = PLACES.iter().position(|place| *place == id) else {
                    return;
                };
                if entries.iter().any(|item| key(item) == Some(&id)) {
                    return;
                }
                let at = PLACES[index + 1..]
                    .iter()
                    .find_map(|later| entries.iter().position(|item| key(item) == Some(later)))
                    .unwrap_or(entries.len());
                entries.insert(at, json!({"kind":"place","place":id}));
            }
            Self::Move { key: id, before } => {
                let Some(from) = entries.iter().position(|item| key(item) == Some(&id)) else {
                    return;
                };
                let row = entries.remove(from);
                let at = before
                    .as_deref()
                    .and_then(|next| entries.iter().position(|item| key(item) == Some(next)))
                    .unwrap_or(entries.len());
                entries.insert(at, row);
            }
            Self::Add { uris } => {
                for uri in uris {
                    add(entries, &uri, false);
                }
            }
        }
    }
}

fn change(
    app: &App,
    settings: &Settings,
    change: impl FnOnce(&mut Vec<Value>),
) -> Result<(), String> {
    let settings = settings.change(|settings| {
        if !settings["sidebar"].is_array() {
            settings["sidebar"] = Value::Array(defaults());
        }
        change(settings["sidebar"].as_array_mut().expect("a list by now"));
    })?;
    announce(app, &settings);
    Ok(())
}

#[command]
pub fn edit_sidebar(app: App, settings: State<Settings>, edit: Edit) -> Result<(), String> {
    change(&app, &settings, |entries| edit.apply(entries))
}

/// Puts a file or folder in the sidebar, or takes it out again.
#[command]
pub fn toggle_pin(app: App, settings: State<Settings>, uri: String) -> Result<(), String> {
    change(&app, &settings, |entries| add(entries, &uri, true))
}

/// Gives folders an icon and a color, or their usual look back.
#[command]
pub fn set_look(
    app: App,
    settings: State<Settings>,
    uris: Vec<String>,
    look: Option<FolderLook>,
) -> Result<(), String> {
    let changed = uris
        .iter()
        .filter_map(|uri| File::for_uri(uri).path())
        .filter(|path| !vaults::inside_locked(path))
        .try_for_each(|path| rover_lib::set_folder_look(&path, look.as_ref()));
    announce(&app, &settings.read());
    changed
}

/// Looks up a file or folder that isn't among the ones on screen.
#[command]
pub async fn about(uri: String) -> Result<Entry, String> {
    adler::blocking(move || {
        let file = File::for_uri(&uri);
        let parent = file
            .parent()
            .ok_or_else(|| t!(L10N, "rover-files-invalid-source"))?;
        file.query_info(ATTRIBUTES, FileQueryInfoFlags::NONE, Cancellable::NONE)
            .map(|info| Entry::new(&parent, info))
            .map_err(|error| error.message().to_owned())
    })
    .await
}

/// Everything in the trash, whichever drive it's from.
#[command]
pub async fn trashed() -> Result<Vec<String>, String> {
    adler::blocking(|| {
        let trash = File::for_uri("trash:///");
        trash
            .enumerate_children(
                "standard::name",
                FileQueryInfoFlags::NOFOLLOW_SYMLINKS,
                Cancellable::NONE,
            )
            .and_then(|files| {
                files
                    .map(|info| Ok(trash.child(info?.name()).uri().to_string()))
                    .collect()
            })
            .map_err(|error| error.message().to_owned())
    })
    .await
}
