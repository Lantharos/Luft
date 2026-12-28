#[path = "connections/servers.rs"]
mod servers;
use super::Place;
use crate::Sender;
use gio::{Cancellable, File, VolumeMonitor, glib, prelude::*};
use serde::Serialize;
use serde_json::{Value, json};
use std::path::{Path, PathBuf};

#[derive(Serialize)]
struct Device {
    uri: String,
    name: String,
    icon: &'static str,
    unmount: bool,
    used: Option<f64>,
    free: Option<String>,
    total: Option<String>,
}

fn volumes(monitor: &VolumeMonitor, out: &Sender, preview: bool) {
    super::connections::folders(out);
    let mut devices = Vec::new();
    for mount in monitor.mounts() {
        let file = mount.root();
        if mount.is_shadowed() || file.path().is_some_and(|path| path == Path::new("/")) {
            continue;
        }
        let local = file.is_native();
        let stats = local
            .then(|| {
                file.query_filesystem_info("filesystem::size,filesystem::free", Cancellable::NONE)
                    .ok()
            })
            .flatten();
        let bytes = |key| {
            stats
                .as_ref()
                .filter(|s| s.has_attribute(key))
                .map(|s| s.attribute_uint64(key))
        };
        let total = bytes("filesystem::size").filter(|n| *n > 0);
        let free = bytes("filesystem::free");
        let format = |n| String::from(glib::format_size(n));
        devices.push(Device {
            uri: file.uri().into(),
            name: mount.name().into(),
            icon: if local {
                "drive-harddisk"
            } else {
                "folder-remote"
            },
            unmount: !preview && mount.can_unmount(),
            used: free
                .zip(total)
                .map(|(f, t)| 1.0 - f.min(t) as f64 / t as f64),
            free: free.map(format),
            total: total.map(format),
        });
    }
    devices.sort_by(|a, b| a.name.cmp(&b.name));
    out.send("rover.devices", &devices);
}

fn settings() -> PathBuf {
    glib::user_config_dir().join("rover/settings.json")
}

#[derive(serde::Serialize)]
struct Pin {
    #[serde(flatten)]
    place: Place,
    directory: bool,
    look: Option<rover_lib::FolderLook>,
}

fn pins(value: &Value) -> Vec<Pin> {
    value["sidebar"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            if entry["kind"] != "pinned" {
                return None;
            }
            let file = File::for_path(entry["path"].as_str()?);
            let directory = entry["isDir"] == true;
            let mut place = Place::new(
                &file,
                if directory {
                    "folder"
                } else {
                    "text-x-generic"
                },
            );
            if let Some(name) = entry["name"].as_str() {
                place.name = name.to_owned();
            }
            let look = if directory {
                file.path().and_then(|p| rover_lib::folder_look(&p))
            } else {
                None
            };
            Some(Pin {
                place,
                directory,
                look,
            })
        })
        .collect()
}

fn load() -> Result<(Value, Option<glib::GString>), Box<dyn std::error::Error>> {
    let file = File::for_path(settings());
    match file.load_contents(Cancellable::NONE) {
        Ok((bytes, etag)) => Ok((serde_json::from_slice(&bytes)?, etag)),
        Err(e) if e.matches(gio::IOErrorEnum::NotFound) => Ok((json!({}), None)),
        Err(e) => Err(e.into()),
    }
}

fn toggle(uri: &str, value: &mut Value) -> Result<(), Box<dyn std::error::Error>> {
    let file = File::for_uri(uri);
    let Some(path) = file.path() else {
        return Ok(());
    };
    if value.get("sidebar").is_none() {
        value["sidebar"] = Value::Array(
            [
                "home",
                "recent",
                "documents",
                "downloads",
                "music",
                "pictures",
                "videos",
                "trash",
            ]
            .map(|id| json!({"kind":"place","place":id}))
            .into(),
        );
    }
    let sidebar = value["sidebar"]
        .as_array_mut()
        .ok_or(std::io::ErrorKind::InvalidData)
        .map_err(std::io::Error::from)?;
    if let Some(i) = sidebar.iter().position(|item| {
        item["kind"] == "pinned" && item["path"].as_str().map(Path::new) == Some(&path)
    }) {
        sidebar.remove(i);
    } else {
        let name = Place::new(&file, "folder").name;
        sidebar.push(
            json!({"kind":"pinned","name":name,"path":path,"isDir":path.is_dir(),"icon":null}),
        );
    }
    Ok(())
}

fn update(
    topic: &str,
    json: &str,
    out: &Sender,
    preview: &mut Option<Value>,
) -> Result<(), Box<dyn std::error::Error>> {
    let (mut value, etag) = match preview.as_ref() {
        Some(value) => (value.clone(), None),
        None => load()?,
    };
    match topic {
        "rover.remember" | "rover.forget" => servers::remember(topic, json, &mut value)?,
        "rover.pin" => toggle(&serde_json::from_str::<String>(json)?, &mut value)?,
        "rover.mode" => {
            let (path, mode) = serde_json::from_str::<(String, String)>(json)?;
            if !matches!(mode.as_str(), "list" | "grid" | "columns") {
                return Ok(());
            }
            value["folderViewModes"][path] = json!(mode);
        }
        "rover.layout" => {
            let layout: Value = serde_json::from_str(json)?;
            for key in [
                "sortBy",
                "sortAsc",
                "gridSize",
                "showHidden",
                "listColumns",
                "groupBy",
                "detailsOpen",
            ] {
                value[key] = layout[key].clone();
            }
        }
        _ => unreachable!(),
    }
    if preview.is_none() {
        let target = settings();
        std::fs::create_dir_all(target.parent().unwrap())?;
        File::for_path(target).replace_contents(
            &serde_json::to_vec(&value)?,
            etag.as_deref(),
            false,
            gio::FileCreateFlags::PRIVATE,
            Cancellable::NONE,
        )?;
    }
    if matches!(topic, "rover.remember" | "rover.forget") {
        servers::list(out, &value)
    }
    if topic == "rover.pin" {
        out.send("rover.pins", &pins(&value));
    }
    if preview.is_some() {
        *preview = Some(value);
    }
    Ok(())
}

fn navigate(out: &Sender, file: &File) {
    out.send("rover.destination", &[file.uri().as_str()]);
}

fn resolve(base: &str, address: &str, out: Sender, active: &mut Cancellable) {
    let address = address.trim();
    let file = if address == "~" || address.starts_with("~/") {
        File::for_path(glib::home_dir())
            .resolve_relative_path(address.trim_start_matches('~').trim_start_matches('/'))
    } else if address.starts_with('/') || address.contains("://") {
        File::for_commandline_arg(address)
    } else {
        File::for_uri(base).resolve_relative_path(address)
    };
    if file.is_native()
        || file.has_uri_scheme("trash")
        || file.has_uri_scheme("recent")
        || file.has_uri_scheme("network")
    {
        navigate(&out, &file);
        return;
    }
    servers::connect(address, out, false, active);
}

pub(super) fn watch(out: Sender) -> impl FnMut(&str, &str) -> bool {
    let memory = std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory");
    let monitor = VolumeMonitor::get();
    let added = out.clone();
    let changed = out.clone();
    let removed = out.clone();
    monitor.connect_mount_added(move |m, _| volumes(m, &added, memory));
    monitor.connect_mount_changed(move |m, _| volumes(m, &changed, memory));
    monitor.connect_mount_removed(move |m, _| volumes(m, &removed, memory));
    volumes(&monitor, &out, memory);
    let data = load().map(|(data, _)| data).unwrap_or_else(|_| json!({}));
    servers::list(&out, &data);
    out.send("rover.pins", &pins(&data));
    out.send(
        "rover.layout",
        &json!({
            "listColumns":data["listColumns"],"groupBy":data["groupBy"],"detailsOpen":data["detailsOpen"],"folderViewModes":data["folderViewModes"],"gridSize":data["gridSize"],
            "sortBy":data["sortBy"],"sortAsc":data["sortAsc"],"showHidden":data["showHidden"],
        }),
    );
    let mut active = Cancellable::new();
    let mut preview = memory.then_some(data);
    move |topic, json| {
        match topic {
            "rover.address" => {
                if let Ok((base, address)) = serde_json::from_str::<(String, String)>(json) {
                    resolve(&base, &address, out.clone(), &mut active);
                }
            }
            "rover.connect" => {
                if let Ok((address, keep)) = serde_json::from_str::<(String, bool)>(json) {
                    servers::connect(&address, out.clone(), keep, &mut active)
                }
            }
            "rover.stopConnecting" => active.cancel(),
            "rover.nearby" => servers::nearby(out.clone()),
            "rover.answer" => {
                if let Ok(answer) = serde_json::from_str(json) {
                    rover_lib::servers::respond(answer)
                }
            }
            "rover.remember" | "rover.forget" | "rover.pin" | "rover.mode" | "rover.layout" => {
                if let Err(err) = update(topic, json, &out, &mut preview) {
                    out.send("rover.locationError", &[err.to_string()]);
                }
            }
            "rover.parent" => {
                if let Ok(uri) = serde_json::from_str::<String>(json) {
                    let entries = super::entries(&File::for_uri(&uri)).unwrap_or_default();
                    out.send("rover.parent", &json!({"uri":uri,"entries":entries}));
                }
            }
            "rover.unmount" => {
                if preview.is_none()
                    && let Ok(uri) = serde_json::from_str::<String>(json)
                    && let Some(mount) = monitor
                        .mounts()
                        .into_iter()
                        .find(|m| m.root().uri() == uri && m.can_unmount())
                {
                    let out = out.clone();
                    mount.unmount_with_operation(
                        gio::MountUnmountFlags::NONE,
                        gio::MountOperation::NONE,
                        Cancellable::NONE,
                        move |result| {
                            if let Err(err) = result {
                                out.send("rover.locationError", &[err.message()]);
                            }
                        },
                    );
                }
            }
            _ => return false,
        }
        true
    }
}
