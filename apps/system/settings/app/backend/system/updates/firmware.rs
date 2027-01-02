use std::collections::HashMap;
use std::fs::File;
use std::os::fd::AsFd;
use std::path::PathBuf;

use adler::Type;
use luft_dbus::failed;
use luft_i18n::t;
use luft_software::{http, task::Task};
use serde::Serialize;
use tokio::sync::mpsc;
use zbus::{Fd, OwnedVariant, Proxy, Variant};

const SERVICE: &str = "org.freedesktop.fwupd";
type Map = HashMap<String, OwnedVariant>;
const UPDATABLE: u64 = 1 << 1;
const NEEDS_RESTART: u64 = (1 << 8) | (1 << 17);

/// An update for a part of this computer.
#[derive(Serialize, Type)]
pub struct FirmwareUpdate {
    pub id: String,
    pub version: String,
    name: String,
    current: Option<String>,
    restart: bool,
    size: u64,
    #[serde(skip)]
    location: String,
}

async fn proxy() -> Result<Proxy<'static>, String> {
    Proxy::new(luft_dbus::system().await?, SERVICE, "/", SERVICE)
        .await
        .map_err(failed)
}

fn text(map: &Map, key: &str) -> Option<String> {
    map.get(key)
        .and_then(|v| String::try_from(v.clone()).ok())
        .filter(|v| !v.is_empty())
}
fn number(map: &Map, key: &str) -> u64 {
    map.get(key)
        .and_then(|v| u64::try_from(v).ok())
        .unwrap_or(0)
}
async fn available(service: &Proxy<'_>, device: &Map) -> Option<FirmwareUpdate> {
    let id = text(device, "DeviceId")?;
    let releases: Vec<Map> = service.call("GetUpgrades", &(id.as_str(),)).await.ok()?;
    let release = releases.first()?;
    let location = release
        .get("Locations")
        .and_then(|v| Vec::<String>::try_from(v.clone()).ok())
        .unwrap_or_default()
        .into_iter()
        .chain(text(release, "Uri"))
        .find(|s| s.starts_with("https://"))?;
    Some(FirmwareUpdate {
        name: text(device, "Name")
            .or_else(|| text(device, "Vendor"))
            .unwrap_or_else(|| id.clone()),
        current: text(device, "Version"),
        version: text(release, "Version")?,
        size: number(release, "Size"),
        restart: number(device, "Flags") & NEEDS_RESTART != 0,
        id,
        location,
    })
}
pub async fn list() -> Result<Vec<FirmwareUpdate>, String> {
    let service = proxy().await?;
    let devices: Vec<Map> = service.call("GetDevices", &()).await.map_err(failed)?;
    let mut found = Vec::new();
    for device in devices {
        if number(&device, "Flags") & UPDATABLE != 0
            && let Some(update) = available(&service, &device).await
        {
            found.push(update);
        }
    }
    Ok(found)
}

pub async fn install(id: &str, version: &str, task: Task<'_>) -> Result<(), String> {
    let update = list()
        .await?
        .into_iter()
        .find(|update| update.id == id && update.version == version)
        .ok_or_else(|| t!(settings_lib::L10N, "desktop-firmware-gone"))?;
    let directory = tempfile::tempdir().map_err(failed)?;
    let path = directory.path().join("firmware.cab");
    download(update, path.clone(), task).await?;
    let archive = File::open(path).map_err(failed)?;
    let options: HashMap<&str, Variant> = HashMap::new();
    proxy()
        .await?
        .call_method("Install", &(id, Fd::from(archive.as_fd()), options))
        .await
        .map(drop)
        .map_err(|error| luft_dbus::explain(&error))
}

async fn download(update: FirmwareUpdate, path: PathBuf, task: Task<'_>) -> Result<(), String> {
    let (sent, mut progress) = mpsc::unbounded_channel();
    let cancel = task.cancel.clone();
    let download = adler::blocking(move || {
        let report = |progress| {
            let _ = sent.send(progress);
        };
        let size = (update.size > 0).then_some(update.size);
        let task = Task {
            report: &report,
            cancel: &cancel,
        };
        http::download(&update.location, &path, size, task)
    });
    let follow = async {
        while let Some(progress) = progress.recv().await {
            (task.report)(progress);
        }
    };
    tokio::join!(download, follow).0
}
