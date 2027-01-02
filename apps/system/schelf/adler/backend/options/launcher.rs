use std::path::PathBuf;

use adler::{Type, blocking, command};
use gio::prelude::*;
use gio_unix::DesktopAppInfo;
use luft_app::apps;
use luft_software::http::missing;
use serde::Serialize;

use super::super::preview;

/// The name and pictures an app goes by on this computer.
#[derive(Serialize, Type)]
pub struct Launcher {
    /// What it calls itself.
    own: String,
    custom: Option<String>,
    /// Whether it has an icon someone chose.
    icon: bool,
    /// The symbolic icon someone chose.
    symbolic: Option<PathBuf>,
}

fn read(desktop: &str) -> Result<Launcher, String> {
    let app = DesktopAppInfo::new(desktop).ok_or_else(missing)?;
    Ok(Launcher {
        own: app.name().into(),
        custom: apps::custom_name(desktop),
        icon: apps::custom_icon(desktop).is_some(),
        symbolic: apps::custom_symbolic(desktop),
    })
}

async fn change<E: ToString + Send + 'static>(
    desktop: String,
    work: impl FnOnce(&str) -> Result<(), E> + Send + 'static,
) -> Result<Launcher, String> {
    preview::refuse()?;
    blocking(move || {
        work(&desktop).map_err(|error| error.to_string())?;
        read(&desktop)
    })
    .await
}

/// What the app with this menu entry goes by.
#[command]
pub async fn launcher_options(desktop: String) -> Result<Launcher, String> {
    blocking(move || read(&desktop)).await
}

/// Gives an app another name, or its own again when that's empty.
#[command]
pub async fn rename_launcher(desktop: String, name: String) -> Result<Launcher, String> {
    change(desktop, move |desktop| {
        apps::set_custom_name(desktop, &name)
    })
    .await
}

/// Gives an app another icon, or another symbolic one.
#[command]
pub async fn set_launcher_icon(
    desktop: String,
    symbolic: bool,
    picture: PathBuf,
) -> Result<Launcher, String> {
    change(desktop, move |desktop| {
        if symbolic {
            apps::set_custom_symbolic(desktop, &picture)
        } else {
            apps::set_custom_icon(desktop, &picture)
        }
    })
    .await
}

/// Goes back to the app's own icons.
#[command]
pub async fn reset_launcher_icons(desktop: String) -> Result<Launcher, String> {
    change(desktop, apps::reset_custom_icons).await
}
