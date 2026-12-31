#[path = "../printing/mod.rs"]
mod printing;

use crate::Sender;
use gio::{File, glib, prelude::*};
use luft_dbus::runtime;
use rover_lib::{file_actions, open_with};

/// Tells what files can be done with, for as long as what it gives back is held.
pub fn watch(out: Sender) -> gio::AppInfoMonitor {
    out.send("rover.convertible", &open_with::converter_installed());
    let changed = out.clone();
    let monitor = gio::AppInfoMonitor::get();
    monitor.connect_changed(move |_| {
        changed.send("rover.convertible", &open_with::converter_installed());
    });
    runtime::spawn(async move {
        let _ = file_actions::watch(|items| out.send("rover.extensions", &items), true).await;
    });
    monitor
}

fn local(uri: &str) -> Option<String> {
    let path = File::for_uri(uri).path()?;
    if rover_lib::vaults::inside_locked(&path) {
        return None;
    }
    path.into_os_string().into_string().ok()
}

pub fn request(topic: &str, json: &str, out: &Sender) -> bool {
    match topic {
        "rover.applications" => {
            if let Ok(uri) = serde_json::from_str::<String>(json)
                && let Some(path) = local(&uri)
            {
                let out = out.clone();
                glib::MainContext::ref_thread_default().spawn_local(async move {
                    let apps = gio::spawn_blocking(move || open_with::apps_for(&path))
                        .await
                        .expect("application list");
                    out.send("rover.applications", &(uri, apps));
                });
            }
        }
        "rover.fileApps" => {
            let out = out.clone();
            gio::spawn_blocking(move || out.send("rover.fileApps", &open_with::file_apps()));
        }
        "rover.space" => {
            if let Ok(uri) = serde_json::from_str::<String>(json)
                && let Some(path) = local(&uri)
                && let Err(error) = rover_lib::explore_space(&path, None)
            {
                out.send("rover.locationError", &[error]);
            }
        }
        "rover.defaultApp" => {
            if let Ok((uri, id)) = serde_json::from_str::<(String, String)>(json)
                && let Some(path) = local(&uri)
            {
                let out = out.clone();
                gio::spawn_blocking(move || {
                    if let Err(error) = rover_lib::set_default_app(&path, &id) {
                        out.send("rover.locationError", &[error]);
                    }
                });
            }
        }
        "rover.launchWith" => {
            if let Ok((uri, id)) = serde_json::from_str::<(String, Option<String>)>(json)
                && let Some(path) = local(&uri)
            {
                let out = out.clone();
                gio::spawn_blocking(move || {
                    let result = match id {
                        Some(app) => open_with::launch(&path, &app, None),
                        None => open_with::launch_default(&path, None),
                    };
                    match result {
                        Ok(true) => out.send("rover.extract", &[uri]),
                        Ok(false) => {}
                        Err(error) => out.send("rover.locationError", &[error]),
                    }
                });
            }
        }
        "rover.print" => {
            if let Ok(uris) = serde_json::from_str::<Vec<String>>(json) {
                let out = out.clone();
                runtime::spawn(async move {
                    if let Err(error) = printing::print(out.portal_parent(), uris).await {
                        out.send("rover.locationError", &[error]);
                    }
                });
            }
        }
        "rover.convert" => {
            if let Ok(uris) = serde_json::from_str::<Vec<String>>(json)
                && let Some(paths) = uris.iter().map(|u| local(u)).collect::<Option<Vec<_>>>()
                && let Err(error) = open_with::convert(&paths, None)
            {
                out.send("rover.locationError", &[error]);
            }
        }
        "rover.actionOpened" => {
            if let Ok(id) = serde_json::from_str::<String>(json) {
                runtime::spawn(async move {
                    let _ = file_actions::opened(&id).await;
                });
            }
        }
        "rover.extension" => {
            if let Ok((id, choice, uris)) =
                serde_json::from_str::<(String, String, Vec<String>)>(json)
                && let Some(paths) = uris.iter().map(|u| local(u)).collect::<Option<Vec<_>>>()
            {
                let out = out.clone();
                runtime::spawn(async move {
                    if let Err(error) = file_actions::activate(&id, &choice, &paths).await {
                        out.send("rover.locationError", &[error]);
                    }
                });
            }
        }
        _ => return false,
    }
    true
}
