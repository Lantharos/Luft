pub mod catalog;
pub mod device;
pub mod install;
pub mod invited;
pub mod listing;
pub mod record;
pub mod revocations;
pub mod sabine;
pub mod search;
pub mod signed;
pub mod updates;

use std::collections::BTreeMap;
use std::sync::OnceLock;

use luft_dbus::runtime::block_on;
use luft_software::apps::appimage;
use luft_software::http::missing;
use serde::Serialize;
use specta::Type;

use catalog::{CatalogApp, Kind};
use listing::{Format, StoreDetails};
use revocations::{Block, Severity};
use signed::Age;

pub const DOWNLOADS: &str = "https://dl.schelf.store/";
pub const API: &str = "https://schelf.store/api/v1/";

/// Which of Schelf's programs downloads from schelf.store, which counts its installs by it.
#[derive(Clone, Copy)]
pub enum Client {
    App,
    Cli,
}

static CLIENT: OnceLock<Client> = OnceLock::new();

pub fn identify(client: Client) {
    let _ = CLIENT.set(client);
}

/// The `via` a download from schelf.store carries, naming the program it's for.
pub(crate) fn via() -> &'static str {
    match CLIENT.get() {
        Some(Client::App) => "app",
        Some(Client::Cli) => "cli",
        None => "other",
    }
}

/// Keeps the AppImages schelf.store pulled from starting and turns its pulled
/// extensions off. Sabine refuses pulled Sabine apps itself.
fn enforce(list: &revocations::Revocations) -> Result<(), String> {
    let (extensions, apps): (Vec<_>, Vec<_>) = record::all()
        .into_iter()
        .filter(|(id, app)| {
            list.block(id, Some(&app.version))
                .is_some_and(|block| block.action == Severity::Block)
        })
        .partition(|(_, app)| app.format == Format::LuftExtension);
    for (_, extension) in extensions {
        let _ = block_on(install::extensions::disable(&extension.local));
    }
    let blocked: BTreeMap<String, String> = apps
        .into_iter()
        .filter(|(_, app)| app.format == Format::Appimage)
        .map(|(id, app)| (app.local, id))
        .collect();
    appimage::set_blocked(&blocked)
}

/// Fetches the list of pulled apps and acts on it, as Schelf does every hour.
pub fn check_revocations() -> Result<(), String> {
    enforce(&revocations::refresh()?)
}

/// A store app or extension on this computer.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct InstalledFromStore {
    id: String,
    kind: Kind,
    name: String,
    version: String,
    local: String,
    block: Option<Block>,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct StoreState {
    installed: Vec<InstalledFromStore>,
    out_of_date: bool,
}

pub fn state() -> StoreState {
    let list = revocations::current();
    StoreState {
        installed: record::all()
            .into_iter()
            .map(|(id, app)| InstalledFromStore {
                block: list
                    .as_ref()
                    .and_then(|list| list.block(&id, Some(&app.version))),
                id,
                kind: app.kind,
                name: app.name,
                version: app.version,
                local: app.local,
            })
            .collect(),
        out_of_date: list.is_none_or(|list| list.out_of_date()),
    }
}

pub fn refresh() -> Result<StoreState, String> {
    let catalog = std::thread::spawn(catalog::refresh);
    let checked = check_revocations();
    catalog
        .join()
        .unwrap_or_else(|panic| std::panic::resume_unwind(panic))?;
    checked?;
    Ok(state())
}

pub fn details(id: &str) -> Result<StoreDetails, String> {
    match listing::fetch(id, Age::Within(std::time::Duration::from_secs(60))) {
        Ok(listing) => Ok(StoreDetails::new(listing, record::get(id).as_ref())),
        Err(error) if error == missing() => record::get(id)
            .map(|installed| StoreDetails::gone(id, installed))
            .ok_or(error),
        Err(error) => Err(error),
    }
}

pub fn entry(id: &str) -> Result<Option<CatalogApp>, String> {
    Ok(catalog::current()?.find(id).map(CatalogApp::from))
}
