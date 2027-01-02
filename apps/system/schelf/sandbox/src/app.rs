use std::path::PathBuf;

use luft_i18n::t;
use luft_identity::permissions::{
    self, BUS, CAMERA, DEVICES, DOWNLOADS, FOLDERS, FULL_ACCESS, MICROPHONE, NETWORK, NO, OWN,
    POWER, READ_ONLY_FOLDERS, X11,
};
use luft_software::apps::appimage;
use luft_software::apps::places::{self, Access, Drive};
use zbus::Connection;

use crate::L10N;
use crate::escalate::Asking;
use crate::launch::Power;

pub struct App {
    pub id: String,
    pub name: String,
    pub image: PathBuf,
    pub chromium: bool,
}

impl App {
    pub fn asking(&self) -> Asking {
        Asking {
            id: self.id.clone(),
            name: self.name.clone(),
        }
    }

    pub fn find(id: &str) -> Result<Self, String> {
        let found = appimage::find(id)?;
        Ok(Self {
            id: found.id,
            name: found.name,
            image: found.path,
            chromium: found.chromium,
        })
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Device {
    Usb,
    Serial,
    All,
}

impl Device {
    fn parse(name: &str) -> Option<Self> {
        match name {
            "usb" => Some(Self::Usb),
            "serial" => Some(Self::Serial),
            "all" => Some(Self::All),
            _ => None,
        }
    }
}

/// What you gave the app beyond the sandbox every AppImage gets.
#[derive(Default)]
pub struct Grants {
    pub full_access: bool,
    pub folders: Vec<PathBuf>,
    pub read_only_folders: Vec<PathBuf>,
    pub devices: Vec<Device>,
    pub network: bool,
    pub downloads: bool,
    pub x11: bool,
    pub microphone: bool,
    pub camera: bool,
    /// What it hears sleep, the screen lock and the battery through.
    pub power: Option<Power>,
    pub bus: Vec<String>,
    pub own: Vec<String>,
    /// Where the drives it was given are mounted now.
    pub drives: Vec<(PathBuf, Access)>,
    /// The drives mounted now that it was never asked about.
    pub unasked: Vec<Drive>,
}

fn existing_folders(paths: Vec<String>) -> Vec<PathBuf> {
    paths
        .into_iter()
        .map(PathBuf::from)
        .filter(|folder| folder.is_absolute() && folder.is_dir())
        .collect()
}

async fn power(connection: &Connection, id: &str) -> Option<Power> {
    if permissions::allowed(connection, &POWER, id).await {
        Some(Power::yours().await)
    } else {
        None
    }
}

impl Grants {
    pub async fn of(connection: &Connection, id: &str) -> Result<Self, String> {
        let (
            full_access,
            folders,
            read_only_folders,
            devices,
            network,
            downloads,
            bus,
            own,
            x11,
            microphone,
            camera,
            power,
            held,
            mounted,
        ) = tokio::join!(
            permissions::allowed(connection, &FULL_ACCESS, id),
            permissions::values(connection, &FOLDERS, id),
            permissions::values(connection, &READ_ONLY_FOLDERS, id),
            permissions::values(connection, &DEVICES, id),
            permissions::values(connection, &NETWORK, id),
            permissions::values(connection, &DOWNLOADS, id),
            permissions::values(connection, &BUS, id),
            permissions::values(connection, &OWN, id),
            permissions::allowed(connection, &X11, id),
            permissions::allowed(connection, &MICROPHONE, id),
            permissions::allowed(connection, &CAMERA, id),
            power(connection, id),
            places::held(connection, id),
            places::mounted(),
        );
        let held = held.map_err(|_| t!(L10N, "sandbox-unreadable"))?;
        let mounted = mounted.unwrap_or_default();
        let given =
            |values: zbus::Result<Vec<String>>| values.map_err(|_| t!(L10N, "sandbox-unreadable"));
        Ok(Self {
            full_access,
            folders: existing_folders(given(folders)?),
            read_only_folders: existing_folders(given(read_only_folders)?),
            devices: given(devices)?
                .iter()
                .filter_map(|name| Device::parse(name))
                .collect(),
            network: given(network)?.first().map(String::as_str) != Some(NO),
            downloads: given(downloads)?.first().map(String::as_str) != Some(NO),
            bus: given(bus)?,
            own: given(own)?,
            x11,
            microphone,
            camera,
            power,
            drives: places::reachable(&held, &mounted),
            unasked: places::unasked(&held, &mounted)
                .into_iter()
                .cloned()
                .collect(),
        })
    }

    pub fn has(&self, device: Device) -> bool {
        self.devices.contains(&device) || self.devices.contains(&Device::All)
    }
}
