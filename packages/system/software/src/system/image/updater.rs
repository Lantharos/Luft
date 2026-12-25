use futures_util::{Stream, StreamExt};
use luft_dbus::service::{Service, get};
use luft_dbus::{self as dbus, failed};
use luft_i18n::t;
use luft_variant::{Channel, Variant};
use serde::{Deserialize, Serialize};
use specta::Type;
use zbus::OwnedVariant;
use zbus::fdo::DBusProxy;
use zbus::names::BusName;

use crate::l10n::L10N;
use crate::progress::{Progress, Stage};
use crate::task::{Task, cancelled};

const UPDATER: Service = Service {
    name: "com.lantharos.Updater1",
    path: "/com/lantharos/Updater1",
    interface: "com.lantharos.Updater1",
};
const PROPERTIES: &str = "org.freedesktop.DBus.Properties";
const DOWNLOADED: &str = "Downloaded";
const BUILDING: &str = "Building";

fn stopped() -> String {
    t!(L10N, "software-updater-stopped")
}

type Changes = std::collections::HashMap<String, OwnedVariant>;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Type)]
#[serde(rename_all = "lowercase")]
pub enum Schedule {
    Daily,
    Weekly,
    Never,
}

impl Schedule {
    fn named(name: &str) -> Option<Self> {
        match name {
            "daily" => Some(Self::Daily),
            "weekly" => Some(Self::Weekly),
            "never" => Some(Self::Never),
            _ => None,
        }
    }

    fn name(self) -> &'static str {
        match self {
            Self::Daily => "daily",
            Self::Weekly => "weekly",
            Self::Never => "never",
        }
    }
}

/// How often the system looks for updates by itself, and whether it downloads what it finds.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Type)]
pub struct UpdatePolicy {
    pub schedule: Schedule,
    pub download: bool,
    #[serde(skip)]
    pub checked: Option<u64>,
}

/// When the update service looks for updates by itself, and what it does with them.
pub async fn policy() -> Result<UpdatePolicy, String> {
    let properties = UPDATER.read().await?.ok_or_else(stopped)?;
    let schedule = get::<String>(&properties, "Schedule")
        .and_then(|name| Schedule::named(&name))
        .ok_or_else(stopped)?;
    Ok(UpdatePolicy {
        schedule,
        download: get(&properties, "DownloadAutomatically").unwrap_or(true),
        checked: get::<u64>(&properties, "LastChecked").filter(|checked| *checked > 0),
    })
}

pub async fn set_policy(policy: UpdatePolicy) -> Result<(), String> {
    UPDATER
        .change::<_, ()>("SetSchedule", &(policy.schedule.name(), policy.download))
        .await
        .map_err(|error| dbus::explain(&error))
}

async fn change(method: &str) -> Result<(), String> {
    UPDATER
        .change::<_, ()>(method, &())
        .await
        .map_err(|error| dbus::explain(&error))
}

pub async fn status() -> Result<String, String> {
    UPDATER
        .proxy()
        .await?
        .call("Status", &())
        .await
        .map_err(|error| dbus::explain(&error))
}

pub async fn rollback() -> Result<(), String> {
    change("Rollback").await
}

async fn signals() -> Result<dbus::objects::Signals, String> {
    let connection = dbus::system().await?;
    dbus::objects::signals(connection, UPDATER.name, UPDATER.path).await
}

async fn started() -> Result<bool, String> {
    DBusProxy::new(dbus::system().await?)
        .await
        .map_err(failed)?
        .name_has_owner(BusName::from_static_str(UPDATER.name).map_err(failed)?)
        .await
        .map_err(failed)
}

async fn flag(property: &str) -> Result<bool, String> {
    UPDATER
        .proxy()
        .await?
        .get_property(property)
        .await
        .map_err(failed)
}

pub async fn downloading() -> Result<bool, String> {
    Ok(started().await? && flag("Downloading").await?)
}

fn progress(downloaded: u64, size: Option<u64>) -> Progress {
    match size.filter(|size| *size > 0) {
        Some(size) if downloaded >= size => Progress::new(Stage::Finishing, None),
        Some(size) => Progress::downloading(downloaded, Some(size)),
        None => Progress::new(Stage::Downloading, None),
    }
}

async fn collect(
    mut signals: dbus::objects::Signals,
    size: Option<u64>,
    task: Task<'_>,
) -> Result<(), String> {
    while let Some(message) = signals.next().await {
        let message = message.map_err(failed)?;
        let header = message.header();
        let body = message.body();
        match header.member().map(|member| member.as_str()) {
            Some("Finished") => {
                let (error,): (String,) = body.deserialize().map_err(failed)?;
                return match (error.is_empty(), task.cancel.is_cancelled()) {
                    (true, _) => Ok(()),
                    (false, true) => Err(cancelled()),
                    (false, false) => Err(error),
                };
            }
            Some("PropertiesChanged")
                if header.interface().is_some_and(|name| name == PROPERTIES) =>
            {
                let Ok((_, changes, _)) = body.deserialize::<(String, Changes, Vec<String>)>()
                else {
                    continue;
                };
                let downloaded = changes
                    .get(DOWNLOADED)
                    .and_then(|value| u64::try_from(value).ok());
                if let Some(downloaded) = downloaded {
                    (task.report)(progress(downloaded, size));
                }
                if changes
                    .get(BUILDING)
                    .and_then(|value| bool::try_from(value).ok())
                    == Some(true)
                {
                    task.progress(Stage::Installing, None);
                }
            }
            _ => {}
        }
    }
    Err(stopped())
}

async fn cancellable(
    signals: dbus::objects::Signals,
    size: Option<u64>,
    task: Task<'_>,
) -> Result<(), String> {
    let runtime = tokio::runtime::Handle::current();
    task.cancel
        .while_awaiting(
            move || {
                runtime.spawn(async {
                    let _ = change("Cancel").await;
                });
            },
            collect(signals, size, task),
        )
        .await
        .unwrap_or_else(|| Err(cancelled()))
}

pub async fn download(size: Option<u64>, task: Task<'_>) -> Result<(), String> {
    let signals = signals().await?;
    task.progress(Stage::Preparing, None);
    change("Download").await?;
    cancellable(signals, size, task).await
}

pub async fn switch(variant: Variant, size: Option<u64>, task: Task<'_>) -> Result<(), String> {
    let signals = signals().await?;
    task.progress(Stage::Preparing, None);
    UPDATER
        .change::<_, ()>("SwitchVariant", &(variant.name(),))
        .await
        .map_err(|error| dbus::explain(&error))?;
    cancellable(signals, size, task).await
}

/// Moves the system to another channel, following the download when the move starts now.
/// Returns whether it did; otherwise the system waits for the channel to catch up.
pub async fn switch_channel(channel: Channel, task: Task<'_>) -> Result<bool, String> {
    let signals = signals().await?;
    task.progress(Stage::Preparing, None);
    let moving: bool = UPDATER
        .change("SwitchChannel", &(channel.name(),))
        .await
        .map_err(|error| dbus::explain(&error))?;
    if moving {
        cancellable(signals, None, task).await?;
    }
    Ok(moving)
}

/// Whether a stable version of Luft is out, as far as the update server could say.
#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub enum StableRelease {
    Released,
    NotYet,
    Unknown,
}

pub async fn stable_release() -> StableRelease {
    let answer: Result<String, String> = async {
        UPDATER
            .proxy()
            .await?
            .call("StableReleased", &())
            .await
            .map_err(|error| dbus::explain(&error))
    }
    .await;
    match answer.as_deref() {
        Ok("yes") => StableRelease::Released,
        Ok("no") => StableRelease::NotYet,
        _ => StableRelease::Unknown,
    }
}

pub async fn follow(size: Option<u64>, task: Task<'_>) -> Result<(), String> {
    let signals = signals().await?;
    if !downloading().await? {
        return Ok(());
    }
    let stage = if flag(BUILDING).await? {
        Stage::Installing
    } else {
        Stage::Preparing
    };
    task.progress(stage, None);
    cancellable(signals, size, task).await
}

/// Every signal the updater sends, as `()`.
pub async fn changes() -> Result<impl Stream<Item = ()>, String> {
    Ok(signals().await?.map(drop))
}
