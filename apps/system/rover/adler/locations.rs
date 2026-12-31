#[path = "sidebar/devices.rs"]
mod devices;
use devices::{Window, block_device, volumes};
pub(super) use devices::{server, system_space};
#[path = "sidebar/places.rs"]
mod places;
#[path = "connections/servers.rs"]
mod servers;
use crate::Sender;
use gio::{Cancellable, File, VolumeMonitor, glib, prelude::*};
use luft_dbus::runtime;
use serde_json::{Value, json};
use std::path::PathBuf;

const LAYOUT: [&str; 7] = [
    "sortBy",
    "sortAsc",
    "gridSize",
    "showHidden",
    "listColumns",
    "groupBy",
    "detailsOpen",
];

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
                            Err(luft_i18n::t!(crate::apps::rover::L10N, "rover-drives-not-drive"))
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
            for key in LAYOUT {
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

/// Connects to the server a folder is on, asking for whatever it wants to know.
pub(super) async fn connect(
    out: &Sender,
    folder: &File,
    cancel: &Cancellable,
) -> Result<(), String> {
    let prompts = out.clone();
    let (done, result) = async_channel::bounded(1);
    rover_lib::servers::mount(
        folder.uri().into(),
        Some(cancel),
        move |ask| prompts.send("rover.prompt", &ask),
        move |mounted| {
            let _ = done.try_send(mounted.map(|_| ()).map_err(|error| {
                if error == "cancelled" {
                    String::new()
                } else {
                    error
                }
            }));
        },
    );
    result.recv().await.unwrap_or(Ok(()))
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
    let plugged = out.clone();
    let unplugged = out.clone();
    monitor.connect_volume_added(move |m, _| volumes(m, &plugged, window));
    monitor.connect_volume_removed(move |m, _| volumes(m, &unplugged, window));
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

/// How folders are shown.
pub(super) fn layout(out: &Sender, settings: &Value) {
    let mut layout = json!({ "folderViewModes": settings["folderViewModes"] });
    for key in LAYOUT {
        layout[key] = settings[key].clone();
    }
    out.send("rover.layout", &layout);
}

pub(super) fn picker_places(out: Sender) -> impl FnMut(&str, &str) {
    let data = load().map(|(data, _)| data).unwrap_or_else(|_| json!({}));
    places::send(&out, &data);
    layout(&out, &data);
    let (monitor, open) = monitor_drives(&out, Window::Picker);
    runtime::spawn(super::connections::watch(out.clone(), true));
    let mut preview = preview().then_some(data);
    move |topic, json| {
        let _watch = &monitor;
        match topic {
            "rover.openWindows" => open(json),
            "rover.mode" | "rover.layout" => {
                if let Err(error) = update(topic, json, &out, &mut preview) {
                    out.send("chooser.error", &error.to_string());
                }
            }
            _ => {}
        }
    }
}

pub(super) fn watch(out: Sender) -> impl FnMut(&str, &str) -> bool {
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
    layout(&out, &data);
    let mut active = Cancellable::new();
    let mut preview = memory.then_some(data);
    move |topic, json| {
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
            "rover.about" => places::about(out.clone(), json),
            "rover.trashed" => places::trashed(out.clone()),
            "rover.remember" | "rover.forget" | "rover.pin" | "rover.sidebar" | "rover.mode"
            | "rover.layout" => {
                if let Err(err) = update(topic, json, &out, &mut preview) {
                    out.send("rover.locationError", &[err.to_string()]);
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
