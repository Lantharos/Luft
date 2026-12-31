use std::path::Path;

use gio::{Cancellable, File, VolumeMonitor, glib, prelude::*};
use serde::Serialize;

use super::super::{Place, connections};
use crate::Sender;

#[derive(Serialize)]
struct Device {
    uri: String,
    name: String,
    icon: &'static str,
    action: Option<&'static str>,
    foreign: bool,
    disk: bool,
    space: Option<Space>,
}

#[derive(Serialize)]
struct Space {
    fraction: f64,
    free: String,
    total: String,
}

impl Space {
    fn new(used: u64, free: u64, total: u64) -> Self {
        Self {
            fraction: used as f64 / total as f64,
            free: glib::format_size(free).into(),
            total: glib::format_size(total).into(),
        }
    }
}

pub fn system_space(out: &Sender) -> Option<String> {
    let space =
        rover_lib::drive_usage("/").map(|[used, free, total]| Space::new(used, free, total));
    out.send("rover.systemSpace", &space);
    space.map(|s| s.free)
}

#[derive(Clone, Copy, PartialEq)]
pub enum Window {
    Browser,
    Preview,
    Picker,
}

pub fn volumes(monitor: &VolumeMonitor, out: &Sender, window: Window) {
    if window != Window::Picker {
        connections::folders(out);
    }
    system_space(out);
    let unlocked = rover_lib::vaults::open_folders();
    let mut devices = Vec::new();
    for mount in monitor.mounts() {
        let file = mount.root();
        if mount.is_shadowed() || file.path().is_some_and(|path| path == Path::new("/")) {
            continue;
        }
        let local = file.is_native();
        let uri = if window == Window::Picker {
            let Some(path) = file.path() else { continue };
            File::for_path(path).uri()
        } else {
            file.uri()
        };
        let cloud = file
            .path()
            .is_some_and(|path| path.to_str().is_some_and(rover_lib::is_cloud));
        let folder = file
            .path()
            .is_some_and(|path| unlocked.iter().any(|open| Path::new(open) == path));
        let stats = (local && !cloud && !folder)
            .then(|| {
                file.query_filesystem_info(
                    "filesystem::size,filesystem::free,filesystem::readonly",
                    Cancellable::NONE,
                )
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
        let disk = local && !cloud && block_device(&mount);
        let foreign = disk
            && window == Window::Browser
            && stats
                .as_ref()
                .is_some_and(|info| !info.boolean("filesystem::readonly"))
            && file.path().is_some_and(|path| {
                path.to_str()
                    .is_some_and(rover_lib::belongs_to_someone_else)
            });
        devices.push(Device {
            uri: uri.into(),
            name: mount.name().into(),
            icon: if cloud {
                "cloud"
            } else if folder {
                "lock-open"
            } else if mount.can_eject()
                || mount
                    .drive()
                    .is_some_and(|drive| drive.is_removable() || drive.is_media_removable())
            {
                "media-removable"
            } else if local {
                "drive-harddisk"
            } else {
                remote_icon(&file)
            },
            action: (window == Window::Browser && !cloud && !folder)
                .then(|| removal(&mount))
                .flatten(),
            foreign,
            disk,
            space: free
                .zip(total)
                .map(|(f, t)| Space::new(t.saturating_sub(f), f, t)),
        });
    }
    if window == Window::Browser {
        devices.extend(plugged(monitor));
    }
    devices.sort_by(|a, b| {
        let order = |device: &Device| device.icon == "lock-open";
        order(a).cmp(&order(b)).then_with(|| a.name.cmp(&b.name))
    });
    out.send("rover.devices", &devices);
}

/// Phones and cameras that are plugged in and haven't been opened yet.
fn plugged(monitor: &VolumeMonitor) -> impl Iterator<Item = Device> {
    monitor
        .volumes()
        .into_iter()
        .filter(|volume| volume.get_mount().is_none())
        .filter_map(|volume| {
            let root = volume.activation_root()?;
            let icon = remote_icon(&root);
            (icon != "server").then(|| Device {
                uri: root.uri().into(),
                name: volume.name().into(),
                icon,
                action: None,
                foreign: false,
                disk: false,
                space: None,
            })
        })
}

/// The top of a server or device, by the name it's connected under.
pub fn server(root: &File) -> Place {
    let mut place = Place::new(root, remote_icon(root));
    let mount = VolumeMonitor::get()
        .mounts()
        .into_iter()
        .find(|mount| mount.root().equal(root));
    if let Some(name) = mount.map(|mount| mount.name().into()).or_else(|| {
        url::Url::parse(&place.uri)
            .ok()?
            .host_str()
            .map(str::to_owned)
    }) {
        place.name = name;
    }
    place
}

fn remote_icon(root: &File) -> &'static str {
    match root.uri_scheme().as_deref() {
        Some("mtp" | "afc") => "smartphone",
        Some("gphoto2") => "camera",
        _ => "server",
    }
}

pub fn block_device(mount: &gio::Mount) -> bool {
    mount
        .volume()
        .and_then(|volume| volume.identifier(gio::VOLUME_IDENTIFIER_KIND_UNIX_DEVICE))
        .is_some()
}

fn removal(mount: &gio::Mount) -> Option<&'static str> {
    if mount.can_eject()
        || mount
            .drive()
            .is_some_and(|drive| drive.is_removable() && drive.can_stop())
    {
        Some("eject")
    } else if mount.can_unmount() {
        Some(if mount.root().is_native() {
            "unmount"
        } else {
            "disconnect"
        })
    } else {
        None
    }
}
