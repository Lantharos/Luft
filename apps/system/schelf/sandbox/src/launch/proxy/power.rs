use std::path::PathBuf;

use zbus::{Connection, OwnedObjectPath, OwnedVariant};

const ADDRESS: &str = "DBUS_SYSTEM_BUS_ADDRESS";
const SYSTEM_BUS: &str = "/run/dbus/system_bus_socket";

const LOGIND: &str = "org.freedesktop.login1";
const MANAGER: &str = "/org/freedesktop/login1";
const SLEEP: &str = "org.freedesktop.login1.Manager.PrepareForSleep";
const USER: &str = "org.freedesktop.login1.User";
/// The user of whoever asks.
const YOU: &str = "/org/freedesktop/login1/user/self";
const NO_SESSION: &str = "/";

const UPOWER: &str = "org.freedesktop.UPower";
const SUPPLY: &str = "/org/freedesktop/UPower";
/// The battery UPower combines from every battery the computer has.
const BATTERY: &str = "/org/freedesktop/UPower/devices/DisplayDevice";

const PROPERTIES: &str = "org.freedesktop.DBus.Properties";
const READS: [&str; 2] = ["Get", "GetAll"];

/// Where the system bus listens.
pub(super) fn bus() -> Option<PathBuf> {
    match std::env::var(ADDRESS) {
        Ok(address) => super::path_of(&address),
        Err(_) => Some(SYSTEM_BUS.into()),
    }
}

/// What an app that hears about sleep, the screen lock and the battery
/// reaches on the system bus. It reads and listens, and calls nothing that
/// changes anything.
pub struct Power {
    /// The session on your screen, whose lock it hears about. Sessions of
    /// other people stay out of sight.
    session: Option<OwnedObjectPath>,
}

impl Power {
    pub async fn yours() -> Self {
        Self {
            session: session().await.ok().flatten(),
        }
    }

    pub(super) fn rules(&self) -> Vec<String> {
        let mut rules = vec![
            "--filter".to_owned(),
            format!("--broadcast={LOGIND}={SLEEP}@{MANAGER}"),
        ];
        rules.extend(reads(LOGIND, YOU));
        for (name, path) in [(UPOWER, SUPPLY), (UPOWER, BATTERY)]
            .into_iter()
            .chain(self.session.as_ref().map(|path| (LOGIND, path.as_str())))
        {
            rules.extend(reads(name, path));
            rules.push(format!(
                "--broadcast={name}={PROPERTIES}.PropertiesChanged@{path}"
            ));
        }
        rules
    }
}

fn reads(name: &str, path: &str) -> [String; 2] {
    READS.map(|method| format!("--call={name}={PROPERTIES}.{method}@{path}"))
}

async fn session() -> zbus::Result<Option<OwnedObjectPath>> {
    let display: OwnedVariant = Connection::system()
        .await?
        .call_method(
            Some(LOGIND),
            YOU,
            Some(PROPERTIES),
            "Get",
            &(USER, "Display"),
        )
        .await?
        .body()
        .deserialize()?;
    let (_, session): (String, OwnedObjectPath) = display.try_into()?;
    Ok((session.as_str() != NO_SESSION).then_some(session))
}
