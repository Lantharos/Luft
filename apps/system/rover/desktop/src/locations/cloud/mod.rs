mod documents;
mod signin;

pub use signin::SignInStep;

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::sync::{Once, OnceLock};

use futures_util::StreamExt;
use luft_accounts::client::{self, Signal};
use luft_accounts::types::{Drive, FileState};
use luft_app::launch::{self, Token};
use luft_app::{Commands, Empty, Events};
use sabine::SabineWindow;
use serde::Deserialize;
use specta::Type;

use crate::app::events::{CLOUD_CHANGED, DIRECTORY_CHANGED};
use crate::files::watch::DirectoryChanged;

const ADD_ACCOUNT: &str = "kestrel-settings:accounts/add";

static CLOUD_ROOT: OnceLock<PathBuf> = OnceLock::new();
static WATCH: Once = Once::new();

#[derive(Deserialize, Type)]
struct Folder {
    path: String,
}

#[derive(Deserialize, Type)]
struct Handoff {
    path: String,
    token: Option<String>,
}

#[derive(Deserialize, Type)]
struct Paths {
    paths: Vec<String>,
}

#[derive(Deserialize, Type)]
struct Conflict {
    account: String,
    copy: String,
}

pub fn root() -> &'static Path {
    CLOUD_ROOT.get_or_init(|| gio::glib::home_dir().join("Cloud"))
}

pub fn is_cloud(path: &str) -> bool {
    Path::new(path).starts_with(root())
}

fn open(address: &str, token: Option<&str>) -> Result<(), String> {
    launch::open(address, token).map_err(|error| error.to_string())
}

async fn drives(events: Events, Empty {}: Empty) -> Result<Vec<Drive>, String> {
    let drives = client::drives().await?;
    WATCH.call_once(|| {
        luft_app::spawn(watch(events));
    });
    Ok(drives)
}

async fn watch(events: Events) {
    let Ok(signals) = client::signals().await else {
        return;
    };
    let mut signals = pin!(signals);
    while let Some(signal) = signals.next().await {
        match signal {
            Signal::Drives | Signal::Accounts => {
                events.emit(CLOUD_CHANGED, ());
            }
            Signal::Folders(folders) => {
                for folder in folders {
                    events.emit(DIRECTORY_CHANGED, DirectoryChanged::reload(folder));
                }
            }
            Signal::Step { session, step } => signin::announce(&events, session, step),
        }
    }
}

async fn states(Folder { path }: Folder) -> Result<BTreeMap<String, FileState>, String> {
    client::states(&path).await
}

async fn open_in_browser(Handoff { path, token }: Handoff) -> Result<(), String> {
    launch::open_async(&client::web_address(&path).await?, token.as_deref())
        .await
        .map_err(|error| error.to_string())
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    let window = signin::register(documents::register(window));
    window
        .with_async("cloud_drives", events, drives)
        .command_async("cloud_states", states)
        .command_async("cloud_keep", |Paths { paths }| async move {
            client::keep(&paths).await
        })
        .command_async("cloud_free", |Paths { paths }| async move {
            client::free(&paths).await
        })
        .command_async("cloud_share_link", |Folder { path }| async move {
            client::share_link(&path).await
        })
        .command_async("cloud_open_in_browser", open_in_browser)
        .command_async("cloud_dismiss_conflict", |Conflict { account, copy }| async move {
            client::dismiss_conflict(&account, &copy).await
        })
        .command("cloud_add_account", |Token { token }| {
            open(ADD_ACCOUNT, token.as_deref())
        })
}
