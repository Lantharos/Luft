use adler::{App, Topic, command};
use gio::prelude::*;
use gio::{AppInfoMonitor, File};
use rover_lib::file_actions::{self, FileAction};
use rover_lib::open_with::{self, OpenWithApps};

use super::printing;

/// Whether the app that converts files is there.
pub static CONVERTIBLE: Topic<bool> = Topic::new("convertible").from_setup();

/// What extensions can do with files.
pub static EXTENSIONS: Topic<[FileAction]> = Topic::new("extensions");

/// Keeps hearing which apps there are.
pub struct Installed(#[expect(dead_code, reason = "its signals stop with it")] AppInfoMonitor);

pub fn watch(app: &App) {
    app.send(&CONVERTIBLE, &open_with::converter_installed());
    let monitor = AppInfoMonitor::get();
    let changed = app.clone();
    monitor.connect_changed(move |_| {
        changed.send(&CONVERTIBLE, &open_with::converter_installed());
    });
    app.manage(Installed(monitor));
    let app = app.clone();
    adler::spawn(async move {
        let _ = file_actions::watch(|actions| app.send(&EXTENSIONS, &actions)).await;
    });
}

/// The path of a file on this computer that isn't locked away.
pub fn local(uri: &str) -> Option<String> {
    let path = File::for_uri(uri).path()?;
    if rover_lib::vaults::inside_locked(&path) {
        return None;
    }
    path.into_os_string().into_string().ok()
}

fn all_local(uris: &[String]) -> Option<Vec<String>> {
    uris.iter().map(|uri| local(uri)).collect()
}

/// The apps that suit a file.
#[command]
pub async fn apps_for(uri: String) -> Option<OpenWithApps> {
    let path = local(&uri)?;
    Some(adler::blocking(move || open_with::apps_for(&path)).await)
}

/// Every app that opens files.
#[command]
pub async fn file_apps() -> Vec<luft_app::apps::App> {
    adler::blocking(open_with::file_apps).await
}

/// Has files like this one open in an app from now on.
#[command]
pub async fn set_default_app(uri: String, id: String) -> Result<(), String> {
    let Some(path) = local(&uri) else {
        return Ok(());
    };
    adler::blocking(move || rover_lib::set_default_app(&path, &id)).await
}

/// Opens a file in an app, or in its usual one. Gives whether that is Rover, which extracts it.
#[command]
pub async fn open_file(app: App, uri: String, id: Option<String>) -> Result<bool, String> {
    let Some(path) = local(&uri) else {
        return Ok(false);
    };
    let token = app.activation_token().await;
    adler::blocking(move || match id {
        Some(id) => open_with::launch(&path, &id, token.as_deref()),
        None => open_with::launch_default(&path, token.as_deref()),
    })
    .await
}

#[command]
pub async fn open_terminal(app: App, uri: String) -> Result<(), String> {
    match local(&uri) {
        Some(path) => rover_lib::open_terminal(&path, app.activation_token().await.as_deref()),
        None => Ok(()),
    }
}

/// Opens files in the app that converts them.
#[command]
pub async fn convert(app: App, uris: Vec<String>) -> Result<(), String> {
    match all_local(&uris) {
        Some(paths) => open_with::convert(&paths, app.activation_token().await.as_deref()),
        None => Ok(()),
    }
}

#[command]
pub async fn print(app: App, uris: Vec<String>) -> Result<(), String> {
    printing::print(&app.portal_parent(), uris).await
}

/// Tells an extension that what it offers is on screen.
#[command]
pub async fn extension_opened(id: String) -> Result<(), String> {
    file_actions::opened(&id).await
}

/// Has an extension do something with files, by the key of one of its choices or without any.
#[command]
pub async fn run_extension(
    id: String,
    uris: Vec<String>,
    choice: Option<String>,
) -> Result<(), String> {
    match all_local(&uris) {
        Some(paths) => file_actions::activate(&id, &choice.unwrap_or_default(), &paths).await,
        None => Ok(()),
    }
}
