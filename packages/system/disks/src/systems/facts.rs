use luft_trust::{TRUST, get, group};
use serde::Deserialize;
use zbus::Proxy;

const WINDOWS: &str = "com.lantharos.Windows1";
const WINDOWS_PATH: &str = "/com/lantharos/Windows1";

pub struct OtherStartup {
    pub esp: String,
    pub folder: String,
    pub kind: String,
    pub entries: Vec<(u16, String)>,
    pub partitions: Vec<String>,
}

pub struct WindowsInstall {
    pub device: String,
    pub version: Option<String>,
}

#[derive(Default)]
pub struct Facts {
    pub luft_starts: bool,
    pub startups: Vec<OtherStartup>,
    pub windows: Vec<WindowsInstall>,
}

#[derive(Deserialize)]
struct WindowsStatus {
    installations: Vec<WindowsFound>,
}

#[derive(Deserialize)]
struct WindowsFound {
    device: String,
    version: Option<String>,
}

type Listed = (String, String, String, Vec<(u16, String)>, Vec<String>);

async fn luft_starts() -> bool {
    let properties = TRUST.read().await.ok().flatten().unwrap_or_default();
    get(&group(&properties, "Startup"), "Installed").unwrap_or(false)
}

async fn startups() -> Vec<OtherStartup> {
    luft_trust::call::<_, Vec<Listed>>(&TRUST, "OtherStartups", &())
        .await
        .inspect_err(|error| eprintln!("Other systems' startups couldn't be read: {error}"))
        .unwrap_or_default()
        .into_iter()
        .map(|(esp, folder, kind, entries, partitions)| OtherStartup {
            esp,
            folder,
            kind,
            entries,
            partitions,
        })
        .collect()
}

async fn status() -> Option<String> {
    let proxy = Proxy::new(
        luft_dbus::system().await.ok()?,
        WINDOWS,
        WINDOWS_PATH,
        WINDOWS,
    )
    .await
    .ok()?;
    proxy.call("Status", &()).await.ok()
}

async fn windows() -> Vec<WindowsInstall> {
    status()
        .await
        .and_then(|json| serde_json::from_str::<WindowsStatus>(&json).ok())
        .map(|status| {
            status
                .installations
                .into_iter()
                .map(|found| WindowsInstall {
                    device: found.device,
                    version: found.version,
                })
                .collect()
        })
        .unwrap_or_default()
}

impl Facts {
    pub async fn gather() -> Self {
        if !luft_starts().await {
            return Self::default();
        }
        let (startups, windows) = futures_util::future::join(startups(), windows()).await;
        Self {
            luft_starts: true,
            startups,
            windows,
        }
    }
}
