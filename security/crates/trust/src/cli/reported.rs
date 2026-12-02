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
