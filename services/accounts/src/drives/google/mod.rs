mod changes;
mod documents;
mod tree;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use anyhow::{Result, bail};
use luft_accounts::types::Provider;
use luft_i18n::t;
use tokio::sync::Mutex as AsyncMutex;

pub use changes::poll;
pub use documents::{documents, export, link, rename, share, trash};
use tree::{MY_DRIVE, Place, SHARED_DRIVES, SHARED_WITH_ME, Step, Tree};

use crate::L10N;
use crate::bus::Error;
use crate::hub::Hub;
use crate::providers::google::{self, File};
use crate::providers::{apps, tokens, trouble};
use crate::store::{Record, Secret};

type Shared = Arc<AsyncMutex<Tree>>;

/// The Google Drives that are attached, each with the folders looked into.
#[derive(Default)]
pub struct Google {
    trees: Mutex<HashMap<String, Shared>>,
}

impl Google {
    fn tree(&self, account: &str) -> Result<Shared> {
        self.trees
            .lock()
            .expect("never poisoned")
            .get(account)
            .cloned()
            .ok_or_else(|| Error::Offline(trouble::offline(Provider::Google)).into())
    }

    pub fn forget(&self, account: &str) {
        self.trees.lock().expect("never poisoned").remove(account);
    }

    pub fn attached(&self) -> Vec<String> {
        self.trees
            .lock()
            .expect("never poisoned")
            .keys()
            .cloned()
            .collect()
    }
}

pub fn drive_remote(account: &str) -> String {
    format!("{account}-drive")
}

pub fn shared_drives_remote(account: &str) -> String {
    format!("{account}-shared")
}

async fn access(hub: &Hub, account: &str) -> Result<String> {
    if let Some(token) = hub.tokens.get(account) {
        return Ok(token.to_string());
    }
    let Some(Secret::Token { token }) = hub.keyring.load(account).await? else {
        bail!(Error::SignIn(t!(L10N, "again-missing")));
    };
    tokens::token(hub, account, &apps::GOOGLE, token).await
}

async fn blocking<T: Send + 'static>(
    hub: &Hub,
    account: &str,
    work: impl FnOnce(&str) -> Result<T> + Send + 'static,
) -> Result<T> {
    let access = access(hub, account).await?;
    tokio::task::spawn_blocking(move || work(&access)).await?
}

/// Learns where the drive starts and which shared drives it has, and starts
/// following its changes from here on.
pub async fn prepare(hub: &Hub, record: &Record) -> Result<Vec<tree::Shared>> {
    let (root, drives, token) = blocking(hub, &record.id, |access| {
        Ok((
            google::root(access)?,
            google::shared_drives(access)?,
            google::start_page_token(access)?,
        ))
    })
    .await?;
    let shared = tree::shared_names(drives);
    hub.google.trees.lock().expect("never poisoned").insert(
        record.id.clone(),
        Arc::new(AsyncMutex::new(Tree::new(root, shared.clone(), token))),
    );
    Ok(shared)
}

fn quoted(upstream: &str) -> String {
    format!("\"{}\"", upstream.replace('"', "\"\""))
}

/// The folders at the top of the drive, for rclone's `combine` backend.
pub fn upstreams(account: &str, shared: &[tree::Shared]) -> String {
    let drive = drive_remote(account);
    let mut upstreams = vec![
        format!("{MY_DRIVE}={drive}:"),
        format!("{SHARED_WITH_ME}={drive},shared_with_me=true:"),
    ];
    if !shared.is_empty() {
        upstreams.push(format!(
            "{SHARED_DRIVES}={}:",
            shared_drives_remote(account)
        ));
    }
    upstreams
        .iter()
        .map(|upstream| quoted(upstream))
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn shared_upstreams(account: &str, shared: &[tree::Shared]) -> String {
    let drive = drive_remote(account);
    shared
        .iter()
        .map(|shared| {
            quoted(&format!(
                "{}={drive},team_drive={}:",
                shared.name, shared.id
            ))
        })
        .collect::<Vec<_>>()
        .join(" ")
}

async fn list(hub: &Hub, account: &str, tree: &mut Tree, place: Place, path: &str) -> Result<()> {
    let items = match tree.within(&place) {
        Some(within) => {
            blocking(hub, account, move |access| {
                google::children(access, &within)
            })
            .await?
        }
        None => Vec::new(),
    };
    tree.record(place, path.to_owned(), items);
    Ok(())
}

fn gone() -> Error {
    Error::Gone(t!(L10N, "drive-gone"))
}

/// The folder at `relative` inside the drive, listed.
async fn folder(hub: &Hub, account: &str, tree: &mut Tree, relative: &str) -> Result<Place> {
    let mut place = Place::Top;
    let mut path = String::new();
    for name in relative.split('/').filter(|name| !name.is_empty()) {
        if matches!(tree.step(&place, name), Step::List) {
            list(hub, account, tree, place.clone(), &path).await?;
        }
        place = match tree.step(&place, name) {
            Step::Into(next) => next,
            Step::List | Step::Missing => bail!(gone()),
        };
        path = tree::join(&path, name);
    }
    if tree.items(&place).is_none() {
        list(hub, account, tree, place.clone(), &path).await?;
    }
    Ok(place)
}

/// The file at `relative` inside the drive.
async fn file(hub: &Hub, account: &str, tree: &mut Tree, relative: &str) -> Result<File> {
    let (parent, name) = relative.rsplit_once('/').unwrap_or(("", relative));
    let place = folder(hub, account, tree, parent).await?;
    tree.item(&place, name)
        .cloned()
        .ok_or_else(|| gone().into())
}
