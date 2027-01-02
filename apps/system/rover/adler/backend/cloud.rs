use std::collections::BTreeMap;
use std::path::Path;
use std::pin::pin;

use adler::{App, Event, State, Topic, Type, command};
use futures_util::StreamExt;
use gio::prelude::*;
use gio::{File, glib};
use luft_accounts::client::{self, Signal};
use luft_accounts::types::{
    Credentials, Document, Drive, ExportFormat, FileState, Provider, Service, Step, Usage,
};
use serde::Serialize;

use super::folder::Folders;
use super::latest::Latest;

/// The cloud drives, or nothing when whatever looks after them can't be reached.
pub static CLOUD_DRIVES: Topic<Option<Vec<Drive>>> = Topic::new("cloud-drives");

/// How full cloud drives are, by the address of their folder.
pub static QUOTAS: Topic<BTreeMap<String, Usage>> = Topic::new("quotas");

/// What the cloud knows about the files in the open folder.
pub static CLOUD_FOLDER: Topic<CloudFolder> = Topic::new("cloud-folder");

/// The paths of folders that became different in the cloud.
pub static CLOUD_CHANGED: Event<Vec<String>> = Event::new("cloud-changed");

/// How far signing in to an account is.
pub static SIGN_IN_STEP: Event<SignIn> = Event::new("sign-in-step");

#[derive(Serialize, Type)]
pub struct CloudFolder {
    folder: String,
    states: BTreeMap<String, FileState>,
    /// The ones that are only online.
    documents: Vec<Document>,
}

#[derive(Serialize, Type)]
pub struct SignIn {
    session: String,
    step: Step,
}

/// The folder the cloud is asked about.
#[derive(Default)]
pub struct Cloud(Latest);

async fn announce_drives(app: &App) {
    app.send(&CLOUD_DRIVES, &client::drives().await.ok());
}

async fn announce_quotas(app: &App) {
    let quotas = client::drives()
        .await
        .unwrap_or_default()
        .into_iter()
        .filter_map(|drive| Some((File::for_path(drive.path).uri().into(), drive.usage?)))
        .collect();
    app.send(&QUOTAS, &quotas);
}

/// Follows the cloud drives, with everything that goes on in them.
pub async fn watch(app: App) {
    let signals = client::signals().await;
    announce_drives(&app).await;
    let Ok(signals) = signals else { return };
    let mut signals = pin!(signals);
    while let Some(signal) = signals.next().await {
        match signal {
            Signal::Drives | Signal::Accounts => announce_drives(&app).await,
            Signal::Folders(paths) => app.emit(&CLOUD_CHANGED, paths),
            Signal::Step { session, step } => app.emit(&SIGN_IN_STEP, SignIn { session, step }),
        }
    }
}

/// Follows only how full the cloud drives are.
pub async fn watch_quotas(app: App) {
    let signals = client::signals().await;
    announce_quotas(&app).await;
    let Ok(signals) = signals else { return };
    let mut signals = pin!(signals);
    while let Some(signal) = signals.next().await {
        if matches!(signal, Signal::Drives | Signal::Accounts) {
            announce_quotas(&app).await;
        }
    }
}

/// Asks what the cloud knows about the files in the open folder, and about its documents that are
/// only online if wanted.
#[command]
pub fn look_in_cloud(
    app: App,
    cloud: State<Cloud>,
    folders: State<Folders>,
    folder: String,
    documents: bool,
) {
    if folders.current().path().as_deref() != Some(Path::new(&folder)) {
        return;
    }
    cloud.0.run(async move {
        let (states, documents) = tokio::join!(client::states(&folder), async {
            if documents {
                client::documents(&folder).await.unwrap_or_default()
            } else {
                Vec::new()
            }
        });
        let states = states.unwrap_or_default();
        app.send(
            &CLOUD_FOLDER,
            &CloudFolder {
                folder,
                states,
                documents,
            },
        );
    });
}

/// Keeps files on this computer as well.
#[command]
pub async fn keep_on_device(paths: Vec<String>) -> Result<(), String> {
    client::keep(&paths).await
}

/// Leaves files only in the cloud.
#[command]
pub async fn free_up(paths: Vec<String>) -> Result<(), String> {
    client::free(&paths).await
}

/// A link to a file for other people.
#[command]
pub async fn share_link(path: String) -> Result<String, String> {
    client::share_link(&path).await
}

/// Where a file is on the web.
#[command]
pub async fn web_address(path: String) -> Result<String, String> {
    client::web_address(&path).await
}

#[command]
pub async fn rename_document(path: String, name: String) -> Result<(), String> {
    client::rename_document(&path, &name).await
}

#[command]
pub async fn trash_documents(paths: Vec<String>) -> Result<(), String> {
    for path in paths {
        client::trash_document(&path).await?;
    }
    Ok(())
}

/// Saves a document that is only online to Downloads.
#[command]
pub async fn export_document(path: String, format: ExportFormat) -> Result<(), String> {
    let folder = glib::user_special_dir(glib::UserDirectory::Downloads)
        .unwrap_or_else(|| glib::home_dir().join("Downloads"));
    client::export_document(&path, format, &folder.to_string_lossy()).await?;
    Ok(())
}

/// Stops telling about two versions of a file.
#[command]
pub async fn dismiss_conflict(account: String, copy: String) -> Result<(), String> {
    client::dismiss_conflict(&account, &copy).await
}

/// Starts signing in to Google, for its drive.
#[command]
pub async fn sign_in_to_google() -> Result<SignIn, String> {
    let credentials = Credentials {
        services: vec![Service::Files],
        ..Credentials::default()
    };
    let session = client::sign_in(Provider::Google, &credentials).await?;
    let step = client::step(&session).await?;
    Ok(SignIn { session, step })
}

#[command]
pub async fn stop_signing_in(session: String) -> Result<(), String> {
    client::cancel(&session).await
}
