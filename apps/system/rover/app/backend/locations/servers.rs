use std::cell::RefCell;

use adler::{App, Event, State, Topic, Type, command, data};
use gio::{Cancellable, File, prelude::*};
use luft_i18n::t;
use rover_lib::servers::{self as network, Answer, NetworkAsk, NetworkPlace};
use serde::Serialize;
use serde_json::{Value, json};
use url::Url;

use super::settings::Settings;
use crate::apps::rover::ROVER;

/// The servers Rover knows.
pub static SERVERS: Topic<Servers> = Topic::new("servers").from_setup();

/// A server wants to know something, or has heard enough.
pub static SERVER_ASKS: Event<NetworkAsk> = Event::new("server-asks");

const RECENT: &str = "recentServers";
const SAVED: &str = "networkPlaces";
const REMEMBERED: usize = 8;

#[data]
pub struct Server {
    pub name: String,
    pub uri: String,
}

#[derive(Serialize, Type)]
pub struct Servers {
    /// The addresses connected to lately.
    recent: Vec<String>,
    /// The ones kept in the sidebar.
    saved: Vec<Server>,
}

/// The connection being made, of which there is one at a time.
#[derive(Default)]
pub struct Connecting(RefCell<Cancellable>);

pub fn announce(app: &App, settings: &Value) {
    let kept = |key: &str| settings[key].as_array().into_iter().flatten();
    app.send(
        &SERVERS,
        &Servers {
            recent: kept(RECENT)
                .filter_map(|address| address.as_str().map(str::to_owned))
                .collect(),
            saved: kept(SAVED)
                .filter_map(|server| serde_json::from_value(server.clone()).ok())
                .collect(),
        },
    );
}

/// The scheme GVfs knows a protocol by.
fn scheme(name: &str) -> &str {
    match name {
        "ssh" => "sftp",
        "http" | "webdav" => "dav",
        "https" | "webdavs" => "davs",
        name => name,
    }
}

fn server(address: &str) -> Option<Url> {
    let address = match address.strip_prefix(r"\\") {
        Some(share) => format!("smb://{}", share.replace('\\', "/")),
        None => {
            let (name, rest) = address.split_once("://")?;
            format!("{}://{rest}", scheme(&name.to_ascii_lowercase()))
        }
    };
    let url = Url::parse(&address).ok()?;
    (matches!(
        url.scheme(),
        "sftp"
            | "smb"
            | "ftp"
            | "dav"
            | "davs"
            | "nfs"
            | "afp"
            | "ftps"
            | "mtp"
            | "gphoto2"
            | "afc"
    ) && url.has_host()
        && url.password().is_none()
        && url.query().is_none()
        && url.fragment().is_none())
    .then_some(url)
}

/// Leaves an address out of the ones kept under a key, and gives the others.
fn without(settings: &mut Value, key: &str, url: &Url) -> Vec<Value> {
    let mut kept = match settings[key].take() {
        Value::Array(kept) => kept,
        _ => Vec::new(),
    };
    kept.retain(|entry| entry != url.as_str() && entry["uri"] != url.as_str());
    kept
}

fn remember(settings: &mut Value, url: &Url, keep: bool) {
    let mut recent = without(settings, RECENT, url);
    recent.insert(0, json!(url.as_str()));
    recent.truncate(REMEMBERED);
    settings[RECENT] = Value::Array(recent);
    if keep {
        let mut saved = without(settings, SAVED, url);
        saved.push(json!({"uri": url.as_str(), "name": url.host_str()}));
        settings[SAVED] = Value::Array(saved);
    }
}

/// Connects to the server a folder is on, which asks for whatever it wants to know. Gives whether
/// that worked, and not an error when whoever was asked didn't want to answer.
pub async fn mount(app: &App, folder: &File, cancel: &Cancellable) -> Result<bool, String> {
    let asking = app.clone();
    network::mount(folder, cancel, move |ask| asking.emit(&SERVER_ASKS, ask)).await
}

async fn connect_to(
    app: App,
    connecting: State<Connecting>,
    settings: State<Settings>,
    address: &str,
    keep: bool,
) -> Result<Option<String>, String> {
    let url = server(address).ok_or_else(|| t!(ROVER, "rover-connect-invalid-address"))?;
    let cancel = Cancellable::new();
    connecting.0.replace(cancel.clone()).cancel();
    let folder = File::for_uri(url.as_str());
    let mounted = mount(&app, &folder, &cancel).await;
    if cancel.is_cancelled() || !mounted? {
        return Ok(None);
    }
    let settings = settings.change(|settings| remember(settings, &url, keep))?;
    announce(&app, &settings);
    Ok(Some(folder.uri().into()))
}

/// Connects to a server and gives the address of its folder, or nothing when it was called off.
#[command]
pub async fn connect(
    app: App,
    connecting: State<Connecting>,
    settings: State<Settings>,
    address: String,
    keep: bool,
) -> Result<Option<String>, String> {
    connect_to(app, connecting, settings, &address, keep).await
}

/// Where an address typed in a folder leads, connecting to the server it is on first. Nothing when
/// that was called off.
#[command]
pub async fn resolve(
    app: App,
    connecting: State<Connecting>,
    settings: State<Settings>,
    base: String,
    address: String,
) -> Result<Option<String>, String> {
    let address = address.trim();
    let file = super::at(&base, address);
    if !address.starts_with(r"\\") && file.is_native()
        || ["trash", "recent", "network"]
            .iter()
            .any(|scheme| file.has_uri_scheme(scheme))
    {
        return Ok(Some(file.uri().into()));
    }
    connect_to(app, connecting, settings, address, false).await
}

#[command]
pub fn stop_connecting(connecting: State<Connecting>) {
    connecting.0.borrow().cancel();
}

/// Answers what a server asked.
#[command]
pub fn answer_server(answer: Answer) {
    network::respond(answer);
}

/// The servers on this network that can be found.
#[command]
pub async fn nearby_servers() -> Vec<NetworkPlace> {
    network::browse().await
}

/// Keeps a server in the sidebar.
#[command]
pub fn keep_server(app: App, settings: State<Settings>, address: String) -> Result<(), String> {
    let url = server(&address).ok_or_else(|| t!(ROVER, "rover-connect-invalid-address"))?;
    announce(
        &app,
        &settings.change(|settings| remember(settings, &url, true))?,
    );
    Ok(())
}

/// Forgets that a server was connected to lately, or takes one out of the sidebar.
#[command]
pub fn forget_server(
    app: App,
    settings: State<Settings>,
    address: String,
    kept: bool,
) -> Result<(), String> {
    let url = server(&address).ok_or_else(|| t!(ROVER, "rover-connect-invalid-address"))?;
    let key = if kept { SAVED } else { RECENT };
    let settings = settings.change(|settings| {
        settings[key] = Value::Array(without(settings, key, &url));
    })?;
    announce(&app, &settings);
    Ok(())
}
