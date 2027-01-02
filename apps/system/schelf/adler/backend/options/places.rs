use std::cell::RefCell;

use adler::{App, Event, State, Type, command};
use luft_dbus::objects::settle;
use luft_dbus::runtime;
use luft_software::apps::places::{self as given, Access, DriveTarget, GivenDrive, PluggedDrive};
use luft_software::http::missing;
use schelf_core::library::{InstalledApp, Source};
use serde::Serialize;
use tokio::task::JoinHandle;

use super::super::library::{Library, needs_restart};
use super::super::{lasting, preview};

/// A drive was plugged in or taken out.
pub static DRIVES_CHANGED: Event<()> = Event::new("drivesChanged");

/// A folder an app was given.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    path: String,
    read_only: bool,
}

/// The drives and folders an app was given on top of what its sandbox allows.
#[derive(Serialize, Type)]
pub struct Places {
    drives: Vec<GivenDrive>,
    folders: Vec<Folder>,
    /// The drives there are to give.
    available: Vec<PluggedDrive>,
    /// Why there's no telling which drives there are.
    problem: Option<String>,
    /// Whether the app runs, and notices a change only when it starts again.
    restart: bool,
}

fn sandboxed(library: &Library, key: &str) -> Result<InstalledApp, String> {
    let app = library.find(key)?;
    if matches!(app.source, Source::Flatpak | Source::AppImage) {
        Ok(app)
    } else {
        Err(missing())
    }
}

async fn read(id: String, restart: bool) -> Result<Places, String> {
    lasting(async move {
        let session = luft_dbus::session().await?;
        let (available, problem) = match given::plugged(session, &id).await {
            Ok(drives) => (drives, None),
            Err(error) => (Vec::new(), Some(error)),
        };
        Ok(Places {
            drives: given::given(session).await?.remove(&id).unwrap_or_default(),
            folders: given::folders(session, &id)
                .await?
                .into_iter()
                .map(|(path, access)| Folder {
                    path,
                    read_only: access == Access::ReadOnly,
                })
                .collect(),
            available,
            problem,
            restart,
        })
    })
    .await
}

/// The places after a change, with whether the app has to start again for it.
async fn changed(app: &InstalledApp) -> Result<Places, String> {
    read(app.id.clone(), needs_restart(app).await?).await
}

/// The drives and folders an app was given.
#[command]
pub async fn places(library: State<Library>, key: String) -> Result<Places, String> {
    read(sandboxed(&library, &key)?.id, false).await
}

/// Gives an app a drive that's plugged in.
#[command]
pub async fn give_drive(
    library: State<Library>,
    key: String,
    uuid: String,
    drive: String,
    read_only: bool,
) -> Result<Places, String> {
    preview::refuse()?;
    let app = sandboxed(&library, &key)?;
    let target = DriveTarget {
        app: app.id.clone(),
        uuid,
        drive,
        read_only,
    };
    lasting(async move { given::give_chosen(luft_dbus::session().await?, target).await }).await?;
    changed(&app).await
}

/// Takes a drive away from an app.
#[command]
pub async fn take_drive(
    library: State<Library>,
    key: String,
    uuid: String,
    drive: String,
) -> Result<Places, String> {
    preview::refuse()?;
    let app = sandboxed(&library, &key)?;
    let target = DriveTarget {
        app: app.id.clone(),
        uuid,
        drive,
        read_only: false,
    };
    lasting(async move { given::take_chosen(luft_dbus::session().await?, target).await }).await?;
    changed(&app).await
}

/// Gives an app a folder.
#[command]
pub async fn add_folder(
    library: State<Library>,
    key: String,
    path: String,
) -> Result<Places, String> {
    preview::refuse()?;
    let app = sandboxed(&library, &key)?;
    let id = app.id.clone();
    lasting(async move {
        given::give_folder(luft_dbus::session().await?, &id, &path, Access::ReadWrite).await
    })
    .await?;
    changed(&app).await
}

/// Takes a folder away from an app.
#[command]
pub async fn remove_folder(
    library: State<Library>,
    key: String,
    path: String,
) -> Result<Places, String> {
    preview::refuse()?;
    let app = sandboxed(&library, &key)?;
    let id = app.id.clone();
    lasting(async move { given::take_folder(luft_dbus::session().await?, &id, &path).await })
        .await?;
    changed(&app).await
}

/// Says each time the drives plugged in may have changed, until it's dropped.
struct Watch(JoinHandle<()>);

impl Drop for Watch {
    fn drop(&mut self) {
        self.0.abort();
    }
}

#[derive(Default)]
pub struct Drives(RefCell<Option<Watch>>);

/// Follows the drives that are plugged in, or stops to.
#[command]
pub fn watch_drives(app: App, drives: State<Drives>, on: bool) {
    let watch = on.then(|| {
        Watch(runtime::spawn(async move {
            let mut changes = match given::changes().await {
                Ok(changes) => changes,
                Err(error) => return eprintln!("Schelf can't follow drives: {error}"),
            };
            while settle(&mut changes).await {
                app.emit(&DRIVES_CHANGED, ());
            }
        }))
    });
    drives.0.replace(watch);
}
