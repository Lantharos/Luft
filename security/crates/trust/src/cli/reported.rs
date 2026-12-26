use std::collections::HashMap;

use anyhow::{Context, Result};
use zbus::{Connection, OwnedVariant, Proxy};

use crate::anticheat::{self, Readiness};
use crate::service::{NAME, PATH};

type Dict = HashMap<String, OwnedVariant>;

/// What trustd, which can read the firmware's measurements and Fedora's shim, found.
pub struct AntiCheat {
    pub readiness: Readiness,
    pub other_keys: Vec<String>,
}

fn value<T: TryFrom<OwnedVariant>>(dict: &Dict, key: &str) -> Result<T> {
    dict.get(key)
        .and_then(|value| value.try_clone().ok())
        .and_then(|value| T::try_from(value).ok())
        .with_context(|| format!("trustd didn't report {key}."))
}

/// The system disk as trustd reads it, which needs root to read it directly.
pub struct Disk {
    pub device: String,
    pub encrypted: bool,
    pub unlock: Vec<String>,
    pub recovery_key_stored: bool,
    pub tpm_refused: bool,
}

pub fn disk() -> Result<Disk> {
    luft_dbus::runtime::block_on(async {
        let connection = Connection::system().await?;
        let trust = Proxy::new(&connection, NAME, PATH, NAME).await?;
        let disk: Dict = trust.get_property("Disk").await?;
        Ok(Disk {
            device: value(&disk, "Device")?,
            encrypted: value(&disk, "Encrypted")?,
            unlock: value(&disk, "Unlock")?,
            recovery_key_stored: value(&disk, "RecoveryKeyStored")?,
            tpm_refused: value(&disk, "TpmRefused")?,
        })
    })
}

pub fn anti_cheat() -> Result<AntiCheat> {
    luft_dbus::runtime::block_on(async {
        let connection = Connection::system().await?;
        let trust = Proxy::new(&connection, NAME, PATH, NAME).await?;
        let anti_cheat: Dict = trust.get_property("AntiCheat").await?;
        let signing_key: Dict = trust.get_property("SigningKey").await?;
        Ok(AntiCheat {
            readiness: anticheat::reported(
                value(&anti_cheat, "Checks")?,
                value(&anti_cheat, "UsesLuftKey")?,
            ),
            other_keys: value(&signing_key, "OtherKeys")?,
        })
    })
}
