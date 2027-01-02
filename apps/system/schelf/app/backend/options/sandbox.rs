use adler::{State, Type, blocking, command};
use luft_dbus::runtime::block_on;
use luft_software::apps::appimage;
use luft_software::apps::flatpak::{self, Permissions};
use luft_software::http::missing;
use schelf_core::library::full_access::{self, Change};
use schelf_core::library::{InstalledApp, Source};
use serde::{Deserialize, Serialize};

use super::super::library::{Library, needs_restart};
use super::super::preview;

/// What an app may use.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Sandbox {
    full_access: bool,
    /// What its sandbox opens to it.
    access: Permissions,
    /// Why it says it needs full access.
    reason: Option<String>,
    /// Whether it runs, and notices a change only when it starts again.
    restart: bool,
}

#[derive(Deserialize, Type, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum SandboxSwitch {
    FullAccess,
    Downloads,
    Camera,
    Microphone,
    Power,
    X11,
}

/// Why an AppImage says it needs full access.
fn reason(app: &InstalledApp) -> Option<String> {
    if app.source != Source::AppImage {
        return None;
    }
    let file = appimage::find(&app.id).ok()?;
    appimage::inspect(&file.path).ok()?.declaration?.unsandboxed
}

fn read(app: &InstalledApp) -> Result<Sandbox, String> {
    let access = match app.source {
        Source::AppImage => block_on(appimage::granted(&app.id))?,
        Source::Flatpak => flatpak::permissions(
            app.installation.ok_or_else(missing)?,
            app.reference.as_deref().ok_or_else(missing)?,
        )?,
        _ => return Err(missing()),
    };
    Ok(Sandbox {
        full_access: block_on(flatpak::has_full_access(&app.id)),
        access,
        reason: reason(app),
        restart: false,
    })
}

fn change(app: &InstalledApp, switch: SandboxSwitch, on: bool) -> Result<(), String> {
    let switch = match switch {
        SandboxSwitch::FullAccess => {
            return block_on(full_access::change(Change {
                id: app.id.clone(),
                source: app.source,
                on,
            }));
        }
        SandboxSwitch::Downloads => appimage::Switch::Downloads,
        SandboxSwitch::Camera => appimage::Switch::Camera,
        SandboxSwitch::Microphone => appimage::Switch::Microphone,
        SandboxSwitch::Power => appimage::Switch::Power,
        SandboxSwitch::X11 => appimage::Switch::X11,
    };
    if app.source != Source::AppImage {
        return Err(missing());
    }
    block_on(appimage::set_switch(&app.id, switch, on))
}

/// What an installed app may use.
#[command]
pub async fn sandbox(library: State<Library>, key: String) -> Result<Sandbox, String> {
    let app = library.find(&key)?;
    blocking(move || read(&app)).await
}

#[command]
pub async fn set_sandbox(
    library: State<Library>,
    key: String,
    switch: SandboxSwitch,
    on: bool,
) -> Result<Sandbox, String> {
    preview::refuse()?;
    let app = library.find(&key)?;
    let changed = app.clone();
    let sandbox = blocking(move || {
        change(&changed, switch, on)?;
        read(&changed)
    })
    .await?;
    Ok(Sandbox {
        restart: needs_restart(&app).await?,
        ..sandbox
    })
}
