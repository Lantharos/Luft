use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use luft_app::{Appearance, Events};
use serde::Serialize;
use specta::Type;

use crate::APP_ID;
use crate::accounts::{Account, Credentials, Provider, oauth_providers};
use crate::services::cache;
use crate::services::notify::Notifier;
use crate::store::{Identity, Mailbox, Settings, Store};
use crate::sync::Engine;

#[derive(Clone)]
pub struct MailmanState {
    pub events: Events,
    pub store: Store,
    pub engine: Engine,
    pub credentials: Credentials,
    pub notifier: Notifier,
    allowed_files: Arc<Mutex<HashSet<PathBuf>>>,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AppState {
    accounts: Vec<Account>,
    identities: Vec<Identity>,
    mailboxes: Vec<Mailbox>,
    settings: Settings,
    oauth: Vec<Provider>,
    #[serde(flatten)]
    appearance: Appearance,
}

pub fn data_folder() -> PathBuf {
    luft_app::folders::data(APP_ID)
}

pub fn cache_folder() -> PathBuf {
    luft_app::folders::cache(APP_ID)
}

fn is_inside(canonical: &Path, folder: &Path) -> bool {
    std::fs::canonicalize(folder).is_ok_and(|folder| canonical.starts_with(folder))
}

impl MailmanState {
    pub fn new() -> Self {
        let events = Events::default();
        let store = Store::open(&data_folder().join("mail.sqlite")).expect("the mail store opens");
        let credentials = Credentials::default();
        let notifier = Notifier::default();
        notifier.set_enabled(store.settings().notifications);
        cache::tidy(store.clone());
        Self {
            engine: Engine::new(
                store.clone(),
                events.clone(),
                credentials.clone(),
                notifier.clone(),
            ),
            events,
            store,
            credentials,
            notifier,
            allowed_files: Arc::default(),
        }
    }

    pub fn allow_file(&self, path: &Path) {
        if let Ok(canonical) = std::fs::canonicalize(path) {
            self.allowed_files
                .lock()
                .expect("never poisoned")
                .insert(canonical);
        }
    }

    pub fn is_file_allowed(&self, path: &Path) -> bool {
        let Ok(canonical) = std::fs::canonicalize(path) else {
            return false;
        };
        if !canonical.is_file() {
            return false;
        }
        if is_inside(&canonical, &cache::composing()) {
            return true;
        }
        self.allowed_files
            .lock()
            .expect("never poisoned")
            .contains(&canonical)
    }

    /// Whether Mailman wrote the file itself, such as a picture out of a message.
    pub fn is_own_file(&self, path: &Path) -> bool {
        std::fs::canonicalize(path)
            .is_ok_and(|path| path.is_file() && is_inside(&path, &cache_folder()))
    }

    pub fn start(&self) {
        self.notifier.watch(self.events.clone());
        self.engine.start();
    }

    pub async fn app_state(self) -> Result<AppState, String> {
        let appearance = Appearance::current().await;
        Ok(AppState {
            accounts: self.store.accounts()?,
            identities: self.store.identities()?,
            mailboxes: self.store.mailboxes(None)?,
            settings: self.store.settings(),
            oauth: oauth_providers(),
            appearance,
        })
    }
}
