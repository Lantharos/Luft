mod detect;
mod facts;
pub mod luft;
mod names;
mod remove;

use serde::Serialize;
use specta::Type;

use luft_trust::TRUST;

use crate::udisks::{self, snapshot};

pub use facts::Facts;
pub use remove::{GiveBack, Removed, Step, give_back, remove, remove_old_system_startups};

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug, Type)]
#[serde(rename = "SystemKind", rename_all = "kebab-case")]
pub enum Kind {
    Windows,
    Linux,
    OldSystem,
    EarlierLuft,
}

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug, Type)]
#[serde(rename = "PartRole", rename_all = "lowercase")]
pub enum Role {
    System,
    Reserved,
    Recovery,
    Meet,
}

#[derive(Serialize, Clone, Debug, Type)]
#[serde(rename = "SystemPart", rename_all = "camelCase")]
pub struct Part {
    pub block: String,
    pub device: String,
    #[serde(skip)]
    pub partition_uuid: String,
    pub size: u64,
    pub role: Role,
    pub label: String,
    pub filesystem: String,
}

#[derive(Serialize, Clone, Debug, Type)]
#[serde(rename = "SystemStartup", rename_all = "camelCase")]
pub struct Startup {
    #[serde(skip)]
    pub esp: String,
    pub folder: String,
    pub entries: Vec<String>,
}

/// The files of the system Luft replaced, with their size once they were measured.
#[derive(Serialize, Clone, Debug, Type)]
#[serde(rename = "KeptFiles")]
pub struct Kept {
    pub size: Option<u64>,
}

#[derive(Serialize, Clone, Debug, Type)]
#[serde(rename = "OtherSystem", rename_all = "camelCase")]
pub struct System {
    pub id: String,
    pub kind: Kind,
    pub name: String,
    pub drive: String,
    pub size: u64,
    pub parts: Vec<Part>,
    pub kept: Option<Kept>,
    pub startups: Vec<Startup>,
    pub bitlocker: bool,
    pub files: Option<String>,
    pub folder: Option<String>,
}

pub async fn find() -> Result<Vec<System>, String> {
    let facts = Facts::gather().await;
    let snapshot = snapshot::build(&udisks::objects().await?);
    Ok(detect::systems(&snapshot, &facts))
}

/// Adds up what the system Luft replaced takes, which [`find`] then knows.
pub async fn measure_old_system() -> Result<u64, String> {
    luft_trust::call(&TRUST, "OldSystemSize", &()).await
}
