use crate::Sender;
use futures_util::StreamExt;
use gio::{File, FileMonitor, FileMonitorFlags, glib, prelude::*};
use luft_accounts::client::{self, Signal};
use luft_accounts::types::{Credentials, ExportFormat, Provider, Service};
use luft_dbus::runtime;
use rover_lib::vaults;
use serde::Deserialize;
use serde_json::{Value, json};
use std::path::Path;
use std::pin::pin;

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Request {
    Keep { paths: Vec<String> },
    Free { paths: Vec<String> },
    Share { path: String },
    Browser { path: String },
    Rename { path: String, name: String },
    Trash { paths: Vec<String> },
    Export { path: String, format: ExportFormat },
    Dismiss { account: String, copy: String },
    Google,
    Cancel { session: String },
}

impl Request {
    async fn run(self) -> Result<Value, String> {
        match self {
            Self::Keep { paths } => client::keep(&paths).await?,
            Self::Free { paths } => client::free(&paths).await?,
            Self::Share { path } => return client::share_link(&path).await.map(Value::String),
            Self::Browser { path } => return client::web_address(&path).await.map(Value::String),
            Self::Rename { path, name } => client::rename_document(&path, &name).await?,
            Self::Trash { paths } => {
                for path in paths {
                    client::trash_document(&path).await?;
                }
            }
            Self::Export { path, format } => {
                let folder = glib::user_special_dir(glib::UserDirectory::Downloads)
                    .unwrap_or_else(|| glib::home_dir().join("Downloads"));
                return client::export_document(&path, format, &folder.to_string_lossy())
                    .await
                    .map(Value::String);
            }
            Self::Dismiss { account, copy } => client::dismiss_conflict(&account, &copy).await?,
            Self::Google => {
                let credentials = Credentials {
                    services: vec![Service::Files],
                    ..Credentials::default()
                };
                let session = client::sign_in(Provider::Google, &credentials).await?;
                let step = client::step(&session).await?;
                return Ok(json!({"session":session,"step":step}));
            }
            Self::Cancel { session } => client::cancel(&session).await?,
        }
        Ok(Value::Null)
    }
}

async fn drives(out: &Sender, quotas_only: bool) {
    match client::drives().await {
        Ok(drives) if quotas_only => {
            let quotas: std::collections::BTreeMap<_, _> = drives
                .into_iter()
                .filter_map(|d| Some((File::for_path(d.path).uri().to_string(), d.usage?)))
                .collect();
            out.send("rover.quotas", &quotas);
        }
        Ok(drives) => out.send("rover.drives", &drives),
        Err(_) if quotas_only => out.send("rover.quotas", &Value::Null),
        Err(_) => out.send("rover.drives", &Value::Null),
    }
}

pub(super) async fn watch(out: Sender, quotas_only: bool) {
    let stream = client::signals().await;
    drives(&out, quotas_only).await;
    let Ok(stream) = stream else { return };
    let mut stream = pin!(stream);
    while let Some(signal) = stream.next().await {
        match signal {
            Signal::Drives | Signal::Accounts => drives(&out, quotas_only).await,
            _ if quotas_only => {}
            Signal::Folders(paths) => out.send("rover.cloudChanged", &paths),
            Signal::Step { session, step } => {
                out.send("rover.cloudStep", &json!({"session":session,"step":step}))
            }
        }
    }
}

async fn listing(out: Sender, folder: String, docs: bool) {
    let (states, documents) = tokio::join!(client::states(&folder), async {
        if docs {
            client::documents(&folder).await.unwrap_or_default()
        } else {
            Vec::new()
        }
    });
    let states = states.unwrap_or_default();
    out.send(
        "rover.cloudFolder",
        &json!({"folder":folder,"states":states,"documents":documents}),
    );
}

fn reply(out: &Sender, id: u32, result: Result<Value, String>) {
    let reply = match result {
        Ok(data) => json!({"id":id,"data":data}),
        Err(error) => json!({"id":id,"error":error}),
    };
    out.send("rover.connection", &reply);
}

pub(super) fn folders(out: &Sender) {
    out.send("rover.vaultFolders", &vaults::open_folders());
}

fn find_key(out: &Sender) {
    let out = out.clone();
    runtime::handle().spawn_blocking(move || out.send("rover.key", &vaults::plugged_key()));
}

/// Looks for a security key now, and again whenever a device comes or goes.
fn watch_key(out: Sender) -> Option<FileMonitor> {
    find_key(&out);
    let monitor = File::for_path("/dev")
        .monitor_directory(FileMonitorFlags::NONE, gio::Cancellable::NONE)
        .ok()?;
    monitor.connect_changed(move |_, file, _, _| {
        if file
            .basename()
            .is_some_and(|name| name.to_string_lossy().starts_with("hidraw"))
        {
            find_key(&out);
        }
    });
    Some(monitor)
}

pub(super) fn worker(out: Sender) -> impl FnMut(&str, &str, &File) -> bool {
    let preview = std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory");
    runtime::spawn(watch(out.clone(), preview));
    let mut pending: Option<tokio::task::JoinHandle<()>> = None;
    let mut key_monitor = None;
    move |topic, json, folder| {
        match topic {
            "rover.vault" => {
                if let Ok((id, request)) = serde_json::from_str::<(u32, vaults::Request)>(json) {
                    let out = out.clone();
                    runtime::spawn(async move {
                        let touches = out.clone();
                        let result = request
                            .run(move |step| touches.send("rover.touch", &step))
                            .await;
                        folders(&out);
                        reply(&out, id, result);
                    });
                }
            }
            "rover.watchKey" if json == "true" => key_monitor = watch_key(out.clone()),
            "rover.watchKey" => {
                if let Some(monitor) = key_monitor.take() {
                    monitor.cancel();
                }
                out.send("rover.key", &Value::Null);
            }
            "rover.cancelKey" => vaults::cancel_key(),
            "rover.answered" => out.send("rover.connection", &Value::Null),
            "rover.cloud" if !preview => {
                if let Ok((id, request)) = serde_json::from_str::<(u32, Request)>(json) {
                    let out = out.clone();
                    runtime::spawn(async move {
                        reply(&out, id, request.run().await);
                    });
                }
            }
            "rover.cloudList" if !preview => {
                if let Ok((path, docs)) = serde_json::from_str::<(String, bool)>(json)
                    && folder.path().as_deref() == Some(Path::new(&path))
                {
                    if let Some(previous) = pending.take() {
                        previous.abort();
                    }
                    pending = Some(runtime::spawn(listing(out.clone(), path, docs)));
                }
            }
            _ => return false,
        }
        true
    }
}
