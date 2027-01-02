use std::path::Path;

use adler::{App, Topic, Type};
use gio::{Cancellable, File, VolumeMonitor, glib, prelude::*};
use serde::Serialize;

use super::Window;
use crate::apps::rover::backend::locations::{Place, PlaceIcon};
use crate::apps::rover::backend::vaults;

/// Everything that is connected or plugged in.
pub static DEVICES: Topic<[Device]> = Topic::new("devices");

/// How full the computer's own drive is.
pub static SYSTEM_SPACE: Topic<Option<Space>> = Topic::new("system-space");

#[derive(Serialize, Type)]
pub struct Device {
    uri: String,
    name: String,
    icon: PlaceIcon,
    /// What can be done to take it away.
    action: Option<Removal>,
    /// Whether it holds files of someone else.
    foreign: bool,
    disk: bool,
    space: Option<Space>,
}

#[derive(Clone, Copy, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Removal {
    Eject,
    Unmount,
    Disconnect,
}

#[derive(Serialize, Type)]
pub struct Space {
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

pub fn announce_space(app: &App) {
    let space =
        rover_lib::drive_usage("/").map(|[used, free, total]| Space::new(used, free, total));
    app.send(&SYSTEM_SPACE, &space);
}

pub fn announce(monitor: &VolumeMonitor, app: &App, window: Window) {
    if window != Window::Picker {
        vaults::announce(app);
    }
    announce_space(app);
    let unlocked = rover_lib::vaults::open_folders();
    let mut devices: Vec<_> = monitor
        .mounts()
        .iter()
        .filter_map(|mount| mounted(mount, window, &unlocked))
        .collect();
    if window == Window::Browser {
        devices.extend(plugged(monitor));
    }
    devices.sort_by(|a, b| {
        let order = |device: &Device| device.icon == PlaceIcon::LockOpen;
        order(a).cmp(&order(b)).then_with(|| a.name.cmp(&b.name))
    });
    app.send(&DEVICES, &devices);
}

fn mounted(mount: &gio::Mount, window: Window, unlocked: &[String]) -> Option<Device> {
    let file = mount.root();
    let path = file.path();
    if mount.is_shadowed() || path.as_deref() == Some(Path::new("/")) {
        return None;
    }
    let local = file.is_native();
    let uri = if window == Window::Picker {
        File::for_path(path.as_deref()?).uri()
    } else {
        file.uri()
    };
    let cloud = path
        .as_deref()
        .and_then(Path::to_str)
        .is_some_and(rover_lib::is_cloud);
    let folder = path
        .as_deref()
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
            .filter(|stats| stats.has_attribute(key))
            .map(|stats| stats.attribute_uint64(key))
    };
    let total = bytes("filesystem::size").filter(|total| *total > 0);
    let free = bytes("filesystem::free");
    let disk = local && !cloud && block_device(mount);
    let foreign = disk
        && window == Window::Browser
        && stats
            .as_ref()
            .is_some_and(|info| !info.boolean("filesystem::readonly"))
        && path
            .as_deref()
            .and_then(Path::to_str)
            .is_some_and(rover_lib::belongs_to_someone_else);
    Some(Device {
        uri: uri.into(),
        name: mount.name().into(),
        icon: if cloud {
            PlaceIcon::Cloud
        } else if folder {
            PlaceIcon::LockOpen
        } else if mount.can_eject()
            || mount
                .drive()
                .is_some_and(|drive| drive.is_removable() || drive.is_media_removable())
        {
            PlaceIcon::MediaRemovable
        } else if local {
            PlaceIcon::DriveHarddisk
        } else {
            remote_icon(&file)
        },
        action: (window == Window::Browser && !cloud && !folder)
            .then(|| removal(mount))
            .flatten(),
        foreign,
        disk,
        space: free
            .zip(total)
            .map(|(free, total)| Space::new(total.saturating_sub(free), free, total)),
    })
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
            (icon != PlaceIcon::Server).then(|| Device {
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

fn remote_icon(root: &File) -> PlaceIcon {
    match root.uri_scheme().as_deref() {
        Some("mtp" | "afc") => PlaceIcon::Smartphone,
        Some("gphoto2") => PlaceIcon::Camera,
        _ => PlaceIcon::Server,
    }
}

pub fn block_device(mount: &gio::Mount) -> bool {
    mount
        .volume()
        .and_then(|volume| volume.identifier(gio::VOLUME_IDENTIFIER_KIND_UNIX_DEVICE))
        .is_some()
}

fn removal(mount: &gio::Mount) -> Option<Removal> {
    if mount.can_eject()
        || mount
            .drive()
            .is_some_and(|drive| drive.is_removable() && drive.can_stop())
    {
        Some(Removal::Eject)
    } else if mount.can_unmount() {
        Some(if mount.root().is_native() {
            Removal::Unmount
        } else {
            Removal::Disconnect
        })
    } else {
        None
    }
}
