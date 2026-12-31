use super::super::{ATTRIBUTES, Entry, Place};
use crate::Sender;
use gio::{Cancellable, File, FileQueryInfoFlags, glib, prelude::*};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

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

#[derive(Serialize)]
struct Pin {
    key: String,
    #[serde(flatten)]
    place: Place,
    directory: bool,
    locked: bool,
    look: Option<rover_lib::FolderLook>,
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
        "folder"
    } else {
        "text-x-generic"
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
                .is_some_and(|path| rover_lib::vaults::is_locked(&path, false)),
        look: if directory {
            file.path().and_then(|path| rover_lib::folder_look(&path))
        } else {
            None
        },
    })
}

pub(super) fn send(out: &Sender, value: &Value) {
    let fallback;
    let entries = match value["sidebar"].as_array() {
        Some(entries) => entries,
        None => {
            fallback = defaults();
            &fallback
        }
    };
    let keys: Vec<_> = entries.iter().filter_map(key).collect();
    let pins: Vec<_> = entries.iter().filter_map(pin).collect();
    out.send("rover.sidebar", &json!({"keys":keys,"pins":pins}));
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Edit {
    Remove { key: String },
    Show { key: String },
    Move { key: String, before: Option<String> },
    Add { uris: Vec<String> },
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
    if rover_lib::vaults::inside_locked(&path) {
        return;
    }
    let Ok(metadata) = std::fs::metadata(&path) else {
        return;
    };
    let name = Place::new(&file, "folder").name;
    entries
        .push(json!({"kind":"pinned","name":name,"path":id,"isDir":metadata.is_dir(),"icon":null}));
}

pub(super) fn update(
    topic: &str,
    json: &str,
    value: &mut Value,
) -> Result<(), Box<dyn std::error::Error>> {
    if value.get("sidebar").is_none() {
        value["sidebar"] = Value::Array(defaults());
    }
    let entries = value["sidebar"]
        .as_array_mut()
        .ok_or(std::io::Error::from(std::io::ErrorKind::InvalidData))?;
    if topic == "rover.pin" {
        add(
            entries,
            serde_json::from_str::<String>(json)?.as_str(),
            true,
        );
        return Ok(());
    }
    match serde_json::from_str(json)? {
        Edit::Remove { key: id } => entries.retain(|item| key(item) != Some(&id)),
        Edit::Show { key: id } => {
            let Some(index) = PLACES.iter().position(|p| *p == id) else {
                return Ok(());
            };
            if entries.iter().any(|item| key(item) == Some(&id)) {
                return Ok(());
            }
            let at = PLACES[index + 1..]
                .iter()
                .find_map(|later| entries.iter().position(|item| key(item) == Some(later)))
                .unwrap_or(entries.len());
            entries.insert(at, json!({"kind":"place","place":id}));
        }
        Edit::Move { key: id, before } => {
            let Some(from) = entries.iter().position(|item| key(item) == Some(&id)) else {
                return Ok(());
            };
            let row = entries.remove(from);
            let at = before
                .as_deref()
                .and_then(|next| entries.iter().position(|item| key(item) == Some(next)))
                .unwrap_or(entries.len());
            entries.insert(at, row);
        }
        Edit::Add { uris } => {
            for uri in uris {
                add(entries, &uri, false);
            }
        }
    }
    Ok(())
}

/// Looks up a file or folder for something the interface wants to do with it.
pub(super) fn about(out: Sender, json: &str) {
    let Ok((uri, action)) = serde_json::from_str::<(String, String)>(json) else {
        return;
    };
    let file = File::for_uri(&uri);
    let Some(parent) = file.parent() else { return };
    glib::MainContext::ref_thread_default().spawn_local(async move {
        let found = gio::spawn_blocking(move || {
            file.query_info(ATTRIBUTES, FileQueryInfoFlags::NONE, Cancellable::NONE)
                .map(|info| Entry::new(&parent, info))
        })
        .await
        .expect("file lookup");
        match found {
            Ok(entry) => out.send("rover.about", &(entry, action)),
            Err(error) => out.send("rover.locationError", &[error.message()]),
        }
    });
}

/// Finds everything in the trash, whichever drive it's from.
pub(super) fn trashed(out: Sender) {
    gio::spawn_blocking(move || {
        let trash = File::for_uri("trash:///");
        let uris = trash
            .enumerate_children(
                "standard::name",
                FileQueryInfoFlags::NOFOLLOW_SYMLINKS,
                Cancellable::NONE,
            )
            .and_then(|files| {
                files
                    .map(|info| Ok(trash.child(info?.name()).uri().to_string()))
                    .collect::<Result<Vec<_>, _>>()
            });
        match uris {
            Ok(uris) => out.send("rover.trashed", &[uris]),
            Err(error) => out.send("rover.locationError", &[error.message()]),
        }
    });
}
