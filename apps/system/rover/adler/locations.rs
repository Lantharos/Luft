#[path = "sidebar/places.rs"]
mod places;
#[path = "connections/servers.rs"]
mod servers;
use crate::Sender;
use gio::{Cancellable, File, VolumeMonitor, glib, prelude::*};
use luft_dbus::runtime;
use serde::Serialize;
use serde_json::{Value, json};
use std::path::{Path, PathBuf};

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

pub(super) fn system_space(out: &Sender) -> Option<String> {
    let space =
        rover_lib::drive_usage("/").map(|[used, free, total]| Space::new(used, free, total));
    out.send("rover.systemSpace", &space);
    space.map(|s| s.free)
}

#[derive(Clone, Copy, PartialEq)]
enum Window {
    Browser,
    Preview,
    Picker,
}

fn volumes(monitor: &VolumeMonitor, out: &Sender, window: Window) {
    if window != Window::Picker {
        super::connections::folders(out);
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
                "folder-remote"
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
    devices.sort_by(|a, b| {
        let order = |device: &Device| device.icon == "lock-open";
        order(a).cmp(&order(b)).then_with(|| a.name.cmp(&b.name))
    });
    out.send("rover.devices", &devices);
}

fn block_device(mount: &gio::Mount) -> bool {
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

fn detach(monitor: &VolumeMonitor, uri: String, out: Sender) {
    let mount = monitor.mounts().into_iter().find(|m| m.root().uri() == uri);
    glib::MainContext::ref_thread_default().spawn_local(async move {
        let flags = gio::MountUnmountFlags::NONE;
        let prompt = gio::MountOperation::NONE;
        let result = if let Some(mount) = mount {
            if mount.can_eject() {
                mount.eject_with_operation_future(flags, prompt).await
            } else if let Some(drive) = mount.drive().filter(|d| d.is_removable() && d.can_stop()) {
                drive.stop_future(flags, prompt).await
            } else {
                mount.unmount_with_operation_future(flags, prompt).await
            }
        } else {
            Ok(())
        };
        out.send(
            "rover.detached",
            &(uri, result.err().map(|e| e.message().to_string())),
        );
    });
}

fn windows(monitor: &VolumeMonitor, out: Sender) -> async_channel::Sender<(String, bool)> {
    let (signal, changes) = async_channel::bounded(1);
    let volume = {
        let signal = signal.clone();
        move |_: &VolumeMonitor, volume: &gio::Volume| {
            if volume
                .identifier(gio::VOLUME_IDENTIFIER_KIND_UNIX_DEVICE)
                .is_some()
            {
                let _ = signal.try_send(());
            }
        }
    };
    monitor.connect_volume_added(volume.clone());
    monitor.connect_volume_removed(volume);
    let mount = {
        let signal = signal.clone();
        move |_: &VolumeMonitor, mount: &gio::Mount| {
            if mount.root().is_native() {
                let _ = signal.try_send(());
            }
        }
    };
    monitor.connect_mount_added(mount.clone());
    monitor.connect_mount_removed(mount);

    let (requests, pending) = async_channel::unbounded::<(String, bool)>();
    runtime::spawn(async move {
        let mut drives = rover_lib::closed_windows().await;
        out.send("rover.windows", &drives);
        loop {
            tokio::select! {
                Ok(()) = changes.recv() => {
                    let next = rover_lib::closed_windows().await;
                    if next != drives {
                        drives = next;
                        out.send("rover.windows", &drives);
                    }
                }
                request = pending.recv() => {
                    let Ok((device, read_only)) = request else { return };
                    let known = drives.iter().any(|drive| drive.device == device && drive.hibernated == read_only);
                    let out = out.clone();
                    let signal = signal.clone();
                    runtime::spawn(async move {
                        let result = if known {
                            rover_lib::open_windows(&device, read_only).await
                        } else {
                            Err(luft_i18n::t!(crate::l10n::L10N, "rover-drives-not-drive"))
                        };
                        out.send("rover.windowsOpened", &(device, result));
                        let _ = signal.try_send(());
                    });
                }
            }
        }
    });
    requests
}

fn settings() -> PathBuf {
    glib::user_config_dir().join("rover/settings.json")
}

pub(super) fn load() -> Result<(Value, Option<glib::GString>), Box<dyn std::error::Error>> {
    let file = File::for_path(settings());
    match file.load_contents(Cancellable::NONE) {
        Ok((bytes, etag)) => Ok((serde_json::from_slice(&bytes)?, etag)),
        Err(e) if e.matches(gio::IOErrorEnum::NotFound) => Ok((json!({}), None)),
        Err(e) => Err(e.into()),
    }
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
        "rover.pin" | "rover.sidebar" => places::update(topic, json, &mut value)?,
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
    if matches!(topic, "rover.pin" | "rover.sidebar") {
        places::send(out, &value);
    }
    if preview.is_some() {
        *preview = Some(value);
    }
    Ok(())
}

fn navigate(out: &Sender, file: &File) {
    out.send("rover.destination", &[file.uri().as_str()]);
}

pub(super) fn location(base: &str, address: &str) -> File {
    if address == "~" || address.starts_with("~/") {
        File::for_path(glib::home_dir())
            .resolve_relative_path(address.trim_start_matches('~').trim_start_matches('/'))
    } else if address.starts_with('/') || address.contains("://") {
        File::for_commandline_arg(address)
    } else {
        File::for_uri(base).resolve_relative_path(address)
    }
}

pub(super) fn complete(out: Sender, request: &str) {
    let Ok((id, base, path)) = serde_json::from_str::<(u64, String, String)>(request) else {
        return;
    };
    let folder = location(&base, &path);
    glib::MainContext::ref_thread_default().spawn_local(async move {
        let names = gio::spawn_blocking(move || {
            let path = folder.path()?;
            if !rover_lib::chooser_confinement().allows(&path)
                || rover_lib::vaults::inside_locked(&path)
            {
                return None;
            }
            rover_lib::list_folders(path.into_os_string().into_string().ok()?).ok()
        })
        .await
        .expect("folder completion worker")
        .unwrap_or_default();
        out.send("rover.completions", &(id, names));
    });
}

fn resolve(base: &str, address: &str, out: Sender, active: &mut Cancellable) {
    let address = address.trim();
    let file = location(base, address);
    if !address.starts_with(r"\\") && file.is_native()
        || file.has_uri_scheme("trash")
        || file.has_uri_scheme("recent")
        || file.has_uri_scheme("network")
    {
        navigate(&out, &file);
        return;
    }
    servers::connect(address, out, false, active);
}

fn watch_mounts(monitor: &VolumeMonitor, out: &Sender, window: Window) {
    let added = out.clone();
    let changed = out.clone();
    let removed = out.clone();
    monitor.connect_mount_added(move |m, _| volumes(m, &added, window));
    monitor.connect_mount_changed(move |m, _| volumes(m, &changed, window));
    monitor.connect_mount_removed(move |m, _| volumes(m, &removed, window));
    volumes(monitor, out, window);
}

fn preview() -> bool {
    std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory")
}

fn monitor_drives(out: &Sender, window: Window) -> (VolumeMonitor, impl Fn(&str) + use<>) {
    let monitor = VolumeMonitor::get();
    watch_mounts(&monitor, out, window);
    let requests = (!preview()).then(|| windows(&monitor, out.clone()));
    (monitor, move |json| {
        if let Some(requests) = &requests
            && let Ok(request) = serde_json::from_str(json)
        {
            let _ = requests.try_send(request);
        }
    })
}

pub(super) fn picker_places(out: &Sender) -> impl Fn(&str) + use<> {
    let data = load().map(|(data, _)| data).unwrap_or_else(|_| json!({}));
    places::send(out, &data);
    out.send("chooser.modes", &data["folderViewModes"]);
    let (monitor, open) = monitor_drives(out, Window::Picker);
    runtime::spawn(super::connections::watch(out.clone(), true));
    move |json| {
        let _watch = &monitor;
        open(json);
    }
}

pub(super) fn watch(out: Sender) -> impl FnMut(&str, &str, &File) -> bool {
    let memory = preview();
    let (monitor, open) = monitor_drives(
        &out,
        if memory {
            Window::Preview
        } else {
            Window::Browser
        },
    );
    out.send("rover.manageable", &rover_lib::can_manage_drives());
    let data = load().map(|(data, _)| data).unwrap_or_else(|_| json!({}));
    servers::list(&out, &data);
    places::send(&out, &data);
    out.send(
        "rover.layout",
        &json!({
            "listColumns":data["listColumns"],"groupBy":data["groupBy"],"detailsOpen":data["detailsOpen"],"folderViewModes":data["folderViewModes"],"gridSize":data["gridSize"],
            "sortBy":data["sortBy"],"sortAsc":data["sortAsc"],"showHidden":data["showHidden"],
        }),
    );
    let mut active = Cancellable::new();
    let mut preview = memory.then_some(data);
    move |topic, json, folder| {
        match topic {
            "rover.complete" => complete(out.clone(), json),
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
            "rover.look" => {
                if let Ok((uris, look)) =
                    serde_json::from_str::<(Vec<String>, Option<rover_lib::FolderLook>)>(json)
                {
                    for uri in uris {
                        let file = File::for_uri(&uri);
                        if file.parent().as_ref() != Some(folder) {
                            continue;
                        }
                        if let Some(path) = file.path()
                            && !rover_lib::vaults::inside_locked(&path)
                            && let Err(error) = rover_lib::set_folder_look(&path, look.as_ref())
                        {
                            out.send("rover.locationError", &[error]);
                            break;
                        }
                    }
                    if let Some(data) = &preview {
                        places::send(&out, data);
                    } else if let Ok((data, _)) = load() {
                        places::send(&out, &data);
                    }
                }
            }
            "rover.placeInfo" => places::info(&out, json),
            "rover.remember" | "rover.forget" | "rover.pin" | "rover.sidebar" | "rover.mode"
            | "rover.layout" => {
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
            "rover.openWindows" => open(json),
            "rover.detach" => {
                if !memory && let Ok(uri) = serde_json::from_str(json) {
                    detach(&monitor, uri, out.clone());
                }
            }
            "rover.manageDrive" => {
                if let Ok(uri) = serde_json::from_str::<String>(json)
                    && (uri == "file:///"
                        || monitor.mounts().iter().any(|m| {
                            m.root().is_native() && m.root().uri() == uri && block_device(m)
                        }))
                    && let Some(path) = File::for_uri(&uri).path()
                    && let Some(path) = path.to_str()
                    && let Err(error) = rover_lib::manage_drive(path, None)
                {
                    out.send("rover.locationError", &[error]);
                }
            }
            _ => return false,
        }
        true
    }
}
