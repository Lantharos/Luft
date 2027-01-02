pub mod file;
pub mod sources;

use std::cell::{Cell, RefCell};
use std::sync::Arc;

use adler::{App, State, Topic, Type, blocking, command};
use luft_software::http::missing;
use schelf_core::library::{InstalledApp, Source, system};
use schelf_core::store::revocations::{self, Revocation};
use schelf_lib::{Failure, Opening};
use serde::Serialize;
use tokio::sync::Mutex;

use super::queue::plans::{Plan, Plans};
use super::{account, lasting, preview, queue};

/// An installed app.
#[derive(Serialize, Type)]
pub struct Entry {
    #[serde(flatten)]
    app: InstalledApp,
    /// Whether the plan `remove/` and its key removes it.
    removable: bool,
    /// Why its store pulled it, when it did.
    block: Option<Revocation>,
}

/// Everything that's installed, once it was asked for.
pub static INVENTORY: Topic<Vec<Entry>> = Topic::new("inventory");

/// Why system packages can't be changed here, if they can't.
pub static UNAVAILABLE: Topic<Option<String>> = Topic::new("unavailable").from_setup();

/// What's installed here, as last looked at.
#[derive(Default)]
pub struct Library {
    apps: RefCell<Option<Arc<Vec<InstalledApp>>>>,
    asked: Cell<u32>,
    looking: Mutex<()>,
}

impl Library {
    pub fn apps(&self) -> Arc<Vec<InstalledApp>> {
        self.apps.borrow().clone().unwrap_or_default()
    }

    pub fn find(&self, key: &str) -> Result<InstalledApp, String> {
        let apps = self.apps();
        let app = apps.iter().find(|app| app.key == key);
        app.cloned().ok_or_else(missing)
    }

    /// Keeps what changed about one app, without looking at all of them again.
    pub fn change(&self, app: &App, key: &str, change: impl FnOnce(&mut InstalledApp)) {
        let Some(mut apps) = self.apps.borrow().clone() else {
            return;
        };
        if let Some(changed) = Arc::make_mut(&mut apps)
            .iter_mut()
            .find(|app| app.key == key)
        {
            change(changed);
            self.show(app, apps);
        }
    }

    fn show(&self, app: &App, apps: Arc<Vec<InstalledApp>>) {
        let pulled = revocations::current();
        let mut removals = Vec::new();
        let entries = apps
            .iter()
            .map(|installed| {
                let removal = queue::removal(installed);
                let removable = removal.is_some();
                if let Some(job) = removal {
                    removals.push((
                        format!("remove/{}", installed.key),
                        Plan::new(job, Some(installed.key.clone())),
                    ));
                }
                let block = installed.listing.as_deref().and_then(|id| {
                    let version = installed.version.as_deref();
                    pulled.as_ref()?.block(id, version)
                });
                Entry {
                    app: installed.clone(),
                    removable,
                    block,
                }
            })
            .collect();
        app.state::<Plans>().replace("remove/", removals);
        self.apps.replace(Some(apps));
        app.send(&INVENTORY, &entries);
    }
}

pub fn start(app: &App) {
    app.manage(Library::default());
    app.manage(sources::Reviewed::default());
    app.send(&UNAVAILABLE, &system::unavailable());
}

/// Looks again at what's installed, for a window that shows it.
pub fn refresh(app: &App) {
    let library = app.state::<Library>();
    if library.apps.borrow().is_some() {
        let app = app.clone();
        adler::spawn(async move { look(&app, &library).await });
    }
}

/// Skips to the last time it was asked, as what was found before that is old already.
async fn look(app: &App, library: &Library) {
    let asked = library.asked.get() + 1;
    library.asked.set(asked);
    let _turn = library.looking.lock().await;
    if library.asked.get() == asked {
        let apps = blocking(schelf_lib::installed).await;
        library.show(app, Arc::new(apps));
        account::look_again(app);
    }
}

/// Looks at what's installed, which arrives as the inventory.
#[command]
pub async fn refresh_inventory(app: App, library: State<Library>) {
    look(&app, &library).await;
}

/// Starts an app, and says why when it closes again right away.
#[command]
pub async fn open_app(
    app: App,
    library: State<Library>,
    key: String,
) -> Result<Option<Failure>, String> {
    preview::refuse()?;
    let installed = library.find(&key)?;
    let opening = Opening {
        desktop: installed.desktop.ok_or_else(missing)?,
        source: installed.source,
        token: app.activation_token().await,
    };
    lasting(schelf_lib::open(opening)).await
}

/// Whether the app runs, and has to start again for what changed.
pub async fn needs_restart(app: &InstalledApp) -> Result<bool, String> {
    if app.desktop.is_none() {
        return Ok(false);
    }
    let id = app.id.clone();
    blocking(move || schelf_lib::running(&id)).await
}

/// Closes an app and starts it again.
#[command]
pub async fn restart_app(app: App, library: State<Library>, key: String) -> Result<(), String> {
    preview::refuse()?;
    let installed = library.find(&key)?;
    if !matches!(installed.source, Source::AppImage | Source::Flatpak) {
        return Err(missing());
    }
    let desktop = installed.desktop.ok_or_else(missing)?;
    let token = app.activation_token().await;
    blocking(move || schelf_lib::restart(&installed.id, &desktop, token.as_deref())).await
}
