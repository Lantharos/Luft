use std::collections::{BTreeMap, BTreeSet};
use std::fs::File;

use futures_util::future::{Either, select};
use futures_util::{StreamExt, pin_mut};
use luft_dbus::{self as dbus, failed};
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use zbus::DynamicType;
use zbus::Fd;

use crate::apps::startup;
use crate::l10n::L10N;
use crate::progress::Stage;
use crate::system::packager;
use crate::system::repositories::{Described, Draft};
use crate::task::Task;

/// Where a system package came from.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Origin {
    Fedora,
    Luft,
    Repository(String),
    File,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Package {
    pub name: String,
    pub version: String,
    pub arch: String,
    pub summary: String,
    pub requested: bool,
    pub units: Vec<String>,
    pub apps: Vec<String>,
    pub commands: Vec<String>,
    pub origin: Origin,
    pub plain: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Source {
    pub id: String,
    pub name: String,
    pub url: String,
}

/// A repository file that was added, with the sources in it.
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Repository {
    pub file: String,
    pub sources: Vec<Source>,
}

impl Repository {
    pub fn name(&self) -> &str {
        self.sources
            .first()
            .map_or(self.file.as_str(), |source| source.name.as_str())
    }
}

/// The packages added to the system, merged over it as a system extension, and the
/// repositories they can come from besides Fedora.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct SystemPackages {
    pub requested: Vec<String>,
    pub packages: Vec<Package>,
    pub services: Vec<String>,
    /// Those of `services` someone turned off.
    pub services_off: Vec<String>,
    /// Requested packages the running system's build couldn't have, with why.
    pub left_out: BTreeMap<String, String>,
    pub pending: bool,
    pub repositories: Vec<Repository>,
}

impl SystemPackages {
    /// The packages asked for, without what they brought along.
    pub fn requested(&self) -> impl Iterator<Item = &Package> {
        self.packages.iter().filter(|package| package.requested)
    }

    pub fn package(&self, name: &str) -> Option<&Package> {
        self.packages.iter().find(|package| package.name == name)
    }

    /// Where a package came from, in words.
    pub fn origin_of(&self, origin: &Origin) -> String {
        match origin {
            Origin::Fedora => "Fedora".to_owned(),
            Origin::Luft => "Luft".to_owned(),
            Origin::File => t!(L10N, "software-origin-file"),
            Origin::Repository(file) => self
                .repositories
                .iter()
                .find(|repository| &repository.file == file)
                .map_or_else(|| file.clone(), |repository| repository.name().to_owned()),
        }
    }
}

/// What was added to the system, which is nothing on a computer that can't have any.
pub async fn list() -> Result<SystemPackages, String> {
    let Ok(service) = packager() else {
        return Ok(SystemPackages::default());
    };
    let text: String = service
        .proxy()
        .await?
        .call("List", &())
        .await
        .map_err(|error| dbus::explain(&error))?;
    serde_json::from_str(&text).map_err(failed)
}

/// The package in Fedora or the added sources that provides `capability`, such as
/// `libfoo.so.1()(64bit)` or `perl(Foo::Bar)`.
pub async fn provider(capability: &str) -> Result<Option<String>, String> {
    let package: String = packager()?
        .proxy()
        .await?
        .call("Provider", &(capability,))
        .await
        .map_err(|error| dbus::explain(&error))?;
    Ok(Some(package).filter(|package| !package.is_empty()))
}

fn stage(step: &str, method: &str) -> Stage {
    match (step, method) {
        ("downloading", _) => Stage::Downloading,
        ("building", "Remove" | "RemoveRepository") => Stage::Removing,
        ("building", _) => Stage::Installing,
        _ => Stage::Finishing,
    }
}

async fn rebuild<B: Serialize + DynamicType>(
    method: &str,
    body: &B,
    task: Task<'_>,
) -> Result<(), String> {
    let service = packager()?;
    let connection = dbus::system().await?;
    let signals = dbus::objects::signals(connection, service.name, service.path).await?;
    task.progress(Stage::Preparing, None);
    let call = service.change::<_, ()>(method, body);
    let steps = signals.for_each(|message| {
        if let Ok(message) = message
            && message
                .header()
                .member()
                .is_some_and(|member| member == "Step")
            && let Ok((step,)) = message.body().deserialize::<(String,)>()
        {
            task.progress(stage(&step, method), None);
        }
        async {}
    });
    pin_mut!(call, steps);
    match select(call, steps).await {
        Either::Left((result, _)) => result.map_err(|error| dbus::explain(&error)),
        Either::Right(_) => Err(t!(L10N, "software-packages-stopped")),
    }
}

/// Has the service download what installing the packages would, while someone decides, so the
/// install starts with everything in place. Returns at once, and never asks for a password.
pub async fn prepare(names: &[String]) -> Result<(), String> {
    packager()?
        .proxy()
        .await?
        .call::<_, _, ()>("Prepare", &(names,))
        .await
        .map_err(|error| dbus::explain(&error))
}

/// Adds packages to the system. Returns once the running system has them, with their
/// services started.
pub async fn install(names: &[String], task: Task<'_>) -> Result<(), String> {
    rebuild("Install", &(names,), task).await
}

/// Adds a package file to the system by itself. It's kept, so every update of Luft installs
/// it again, but it only changes when another file is opened.
pub async fn install_file(path: &str, task: Task<'_>) -> Result<(), String> {
    let file = File::open(path).map_err(|error| error.to_string())?;
    rebuild("InstallFile", &(Fd::from(&file),), task).await
}

/// Has a service of the system packages start by itself, or never.
pub async fn set_service(unit: &str, on: bool) -> Result<(), String> {
    packager()?
        .change::<_, ()>("SetService", &(unit, on))
        .await
        .map_err(|error| dbus::explain(&error))
}

/// Brings the system packages up to their newest versions now, rather than at the next check
/// for updates.
pub async fn update() -> Result<(), String> {
    packager()?
        .change::<_, ()>("Update", &())
        .await
        .map_err(|error| dbus::explain(&error))
}

/// Removes system packages and everything they brought, leaving the system as it was before.
pub async fn remove(names: &[String], task: Task<'_>) -> Result<(), String> {
    forgetting_removed_apps(rebuild("Remove", &(names,), task)).await
}

/// Checks a repository and its keys, so they can be shown before it's trusted.
pub async fn describe(draft: &Draft) -> Result<Described, String> {
    let text: String = packager()?
        .proxy()
        .await?
        .call(
            "DescribeRepository",
            &(&draft.file, &draft.text, &draft.keys),
        )
        .await
        .map_err(|error| dbus::explain(&error))?;
    serde_json::from_str(&text).map_err(failed)
}

/// Adds a repository, so its packages can be system packages.
pub async fn add_repository(draft: &Draft) -> Result<(), String> {
    packager()?
        .change::<_, ()>("AddRepository", &(&draft.file, &draft.text, &draft.keys))
        .await
        .map_err(|error| dbus::explain(&error))
}

/// Removes a repository and the system packages that came from it.
pub async fn remove_repository(file: &str, task: Task<'_>) -> Result<(), String> {
    forgetting_removed_apps(rebuild("RemoveRepository", &(file,), task)).await
}

fn apps(packages: &SystemPackages) -> BTreeSet<String> {
    packages
        .packages
        .iter()
        .flat_map(|package| package.apps.iter().cloned())
        .collect()
}

/// Runs `removal`, then stops starting the apps it took away when you sign in.
async fn forgetting_removed_apps(
    removal: impl Future<Output = Result<(), String>>,
) -> Result<(), String> {
    let before = apps(&list().await?);
    removal.await?;
    let after = apps(&list().await?);
    for gone in before.difference(&after) {
        startup::forget(gone).map_err(failed)?;
    }
    Ok(())
}
