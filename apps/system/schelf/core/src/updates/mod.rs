use std::collections::BTreeMap;

use luft_dbus::runtime::block_on;
use luft_i18n::t;
use luft_software::apps::flatpak::{self, Installation};
use luft_software::apps::{debian, updates};
use luft_software::system::catalog::{self, without_epoch};
use luft_software::system::rpm_version;
use luft_software::system::system_packages::{self, Origin};
use serde::Serialize;
use specta::Type;
use tokio::task::{JoinHandle, spawn_blocking};

use crate::l10n::{L10N, list_of};
use crate::library::Source;
use crate::store;
use crate::store::listing::Format;
use crate::store::record;
use crate::store::updates::{Checked, StoreUpdate, Unchecked};
use crate::{host, tools};

mod held;

const NAMED: usize = 3;

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdate {
    pub key: String,
    pub source: Source,
    pub id: String,
    pub desktop: Option<String>,
    pub name: String,
    pub icon: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub size: u64,
    pub platform: bool,
    pub installation: Option<Installation>,
    pub reference: Option<String>,
    pub package: Option<String>,
    pub store: Option<StoreUpdate>,
}

fn flatpaks(updates: Vec<flatpak::Update>) -> Vec<AppUpdate> {
    updates
        .into_iter()
        .map(|update| {
            let item = update.installed;
            let desktop = item.launchable.then(|| format!("{}.desktop", item.id));
            AppUpdate {
                key: format!("flatpak/{}", item.reference),
                source: Source::Flatpak,
                name: item.name.clone(),
                icon: None,
                desktop,
                from: (!item.version.is_empty()).then(|| item.version.clone()),
                to: (!update.new_version.is_empty()).then_some(update.new_version),
                size: update.download_size,
                platform: !item.launchable,
                installation: Some(item.installation),
                reference: Some(item.reference),
                package: None,
                store: None,
                id: item.id,
            }
        })
        .collect()
}

fn appimages() -> Vec<AppUpdate> {
    updates::appimages(&record::locals())
        .into_iter()
        .map(|(app, available)| AppUpdate {
            key: format!("appimage/{}", app.id),
            source: Source::AppImage,
            desktop: Some(format!("{}.desktop", app.id)),
            name: app.name,
            icon: app.icon.map(|icon| icon.to_string_lossy().into_owned()),
            from: app.version,
            to: available.version,
            size: available.size,
            platform: false,
            installation: None,
            reference: None,
            package: None,
            store: None,
            id: app.id,
        })
        .collect()
}

/// The system packages someone asked for that Fedora or an added source has a newer version
/// of, each with that version and its size. Package files only change when another file is
/// opened.
fn newer_packages() -> Result<Vec<(system_packages::Package, String, u64)>, String> {
    let packages = block_on(system_packages::list())?;
    let names: Vec<&str> = packages
        .requested()
        .filter(|package| package.origin != Origin::File)
        .map(|package| package.name.as_str())
        .collect();
    let newest = catalog::newest(&names)?;
    Ok(packages
        .requested()
        .filter_map(|package| {
            let (to, size) = newest.get(&package.name)?;
            rpm_version::newer(to, without_epoch(&package.version))
                .then(|| (package.clone(), to.clone(), *size))
        })
        .collect())
}

/// Remembers the newer versions an update just left out, which the running Luft can't take.
pub fn hold_back_unreachable() -> Result<(), String> {
    held::remember(
        newer_packages()?
            .into_iter()
            .map(|(package, to, _)| (package.name, to))
            .collect(),
    )
}

fn system() -> Result<Vec<AppUpdate>, String> {
    let held = held::versions();
    Ok(newer_packages()?
        .into_iter()
        .filter(|(package, to, _)| held.get(&package.name) != Some(to))
        .map(|(package, to, size)| {
            let from = without_epoch(&package.version).to_owned();
            AppUpdate {
                key: format!("system/{}", package.name),
                source: Source::System,
                id: package.name.clone(),
                desktop: package.apps.first().cloned(),
                name: package.name.clone(),
                icon: None,
                from: Some(from),
                to: Some(to),
                size,
                platform: false,
                installation: None,
                reference: None,
                package: Some(package.name),
                store: None,
            }
        })
        .collect())
}

fn debs(updates: debian::Updates) -> Vec<AppUpdate> {
    let apps = debian::installed();
    let mut rows: Vec<AppUpdate> = updates
        .apps
        .into_iter()
        .map(|update| {
            let app = apps.iter().find(|app| app.package == update.package);
            AppUpdate {
                key: format!("deb/{}", update.package),
                source: Source::Debian,
                id: update.package.clone(),
                desktop: app.and_then(|app| app.desktop.first().cloned()),
                name: app.map_or_else(|| update.package.clone(), |app| app.name.clone()),
                icon: app.and_then(|app| app.icon.clone()),
                from: Some(update.from),
                to: Some(update.to),
                size: 0,
                platform: false,
                installation: None,
                reference: None,
                package: Some(update.package),
                store: None,
            }
        })
        .collect();
    if rows.is_empty() && updates.ubuntu {
        rows.push(AppUpdate {
            key: "deb/ubuntu".to_owned(),
            source: Source::Debian,
            id: "ubuntu".to_owned(),
            desktop: None,
            name: debian::ORIGIN.to_owned(),
            icon: None,
            from: None,
            to: None,
            size: 0,
            platform: true,
            installation: None,
            reference: None,
            package: None,
            store: None,
        });
    }
    rows
}

fn from_store(updates: Vec<StoreUpdate>) -> Vec<AppUpdate> {
    updates
        .into_iter()
        .map(|update| {
            let desktop = Some(format!("{}.desktop", update.local));
            let (source, desktop) = match update.format {
                Format::Appimage => (Source::AppImage, desktop),
                Format::Sabine => (Source::Sabine, desktop),
                Format::LuftExtension => (Source::Extension, None),
            };
            AppUpdate {
                key: update.key(),
                source,
                id: update.local.clone(),
                desktop,
                name: update.name.clone(),
                icon: update.icon.clone(),
                from: Some(update.from.clone()),
                to: Some(match &update.replacement {
                    Some(replacement) => format!("{replacement} {}", update.to),
                    None => update.to.clone(),
                }),
                size: update.size,
                platform: false,
                installation: None,
                reference: None,
                package: None,
                store: Some(update),
            }
        })
        .collect()
}

async fn joined<T>(work: JoinHandle<Result<T, String>>) -> Result<T, String> {
    work.await.unwrap_or_else(|error| Err(error.to_string()))
}

fn from_tools(updates: Vec<tools::ToolUpdate>) -> Vec<AppUpdate> {
    updates
        .into_iter()
        .map(|update| AppUpdate {
            key: format!("storetool/{}", update.name),
            source: Source::StoreTool,
            id: update.name.clone(),
            desktop: None,
            name: update.name,
            icon: None,
            from: Some(update.from),
            to: Some(update.to),
            size: 0,
            platform: false,
            installation: None,
            reference: None,
            package: None,
            store: None,
        })
        .collect()
}

fn failure(source: &str, reason: &str) -> String {
    t!(
        L10N,
        "core-updates-check-failed",
        source = source,
        reason = reason
    )
}

/// What to say about the apps or tools of `source` that couldn't be checked: which ones, unless
/// the same thing stood in the way of many.
fn failures(source: &str, unchecked: Vec<Unchecked>) -> Vec<String> {
    let mut by_reason: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for Unchecked { name, reason } in unchecked {
        by_reason.entry(reason).or_default().push(name);
    }
    by_reason
        .into_iter()
        .map(|(reason, names)| {
            if names.len() > NAMED {
                return failure(source, &reason);
            }
            t!(
                L10N,
                "core-updates-check-failed-named",
                names = list_of(&names),
                reason = reason
            )
        })
        .collect()
}

fn when(
    available: bool,
    find: impl FnOnce() -> Result<Vec<AppUpdate>, String>,
) -> Result<Vec<AppUpdate>, String> {
    if available { find() } else { Ok(Vec::new()) }
}

/// Updates for everything installed, from the places this system has.
pub struct Found {
    pub apps: Vec<AppUpdate>,
    /// What couldn't be checked, in words.
    pub failed: Vec<String>,
    /// Luft's own apps that update when the version of Luft waiting for the
    /// next restart starts.
    pub ahead: Vec<String>,
}

pub async fn find() -> Found {
    let luft = host::luft();
    let flatpaks = spawn_blocking(|| when(host::flatpak(), || flatpak::updates().map(flatpaks)));
    let system = spawn_blocking(move || when(luft, system));
    let appimages = spawn_blocking(appimages);
    let debs = spawn_blocking(move || when(luft, || debian::updates().map(debs)));
    let store = spawn_blocking(store::updates::check);
    let store_tools = spawn_blocking(tools::updates);
    let debs = joined(debs).await;
    let Checked {
        updates: store,
        ahead,
        unchecked,
    } = store.await.unwrap_or_default();
    let (tools, unchecked_tools) = store_tools.await.unwrap_or_default();
    let flatpaks = joined(flatpaks).await;
    let system = joined(system).await;
    let mut failed: Vec<String> = [
        ("flathub", flatpaks.as_ref().err()),
        ("system", system.as_ref().err()),
        ("ubuntu", debs.as_ref().err()),
    ]
    .into_iter()
    .filter_map(|(source, reason)| Some(failure(source, reason?)))
    .collect();
    failed.extend(failures("store", unchecked));
    failed.extend(failures("store-tools", unchecked_tools));
    let mut apps: Vec<AppUpdate> = flatpaks.unwrap_or_default();
    apps.extend(appimages.await.unwrap_or_default());
    apps.extend(system.unwrap_or_default());
    apps.extend(debs.unwrap_or_default());
    apps.extend(from_store(store));
    apps.extend(from_tools(tools));
    apps.sort_by_cached_key(|update| (update.platform, update.name.to_lowercase()));
    let keys: Vec<&str> = apps.iter().map(|update| update.key.as_str()).collect();
    if let Err(error) = updates::remember(&keys) {
        eprintln!("Couldn't remember the updates that wait: {error}");
    }
    Found {
        apps,
        failed,
        ahead: ahead.into_iter().map(|update| update.name).collect(),
    }
}

/// Takes updates that were just installed off the ones that wait.
pub fn installed(keys: &[String]) {
    if let Err(error) = updates::forget(keys) {
        eprintln!("Couldn't take installed updates off the ones that wait: {error}");
    }
}
