use std::path::Path;

use futures_util::StreamExt;
use luft_dbus_macros::introspect;
use portguard::mode::Mode;
use tokio::sync::watch;
use zbus::fdo::DBusProxy;
use zbus::names::BusName;
use zbus::proxy::CacheProperties;
use zbus::{Connection, proxy};

const BOLT: &str = "org.freedesktop.bolt";
const THUNDERBOLT: &str = "/sys/bus/thunderbolt/devices";
const DISABLED: &str = "disabled";
const ENABLED: &str = "enabled";

#[introspect]
#[proxy(
    interface = "org.freedesktop.bolt1.Manager",
    default_service = "org.freedesktop.bolt",
    default_path = "/org/freedesktop/bolt"
)]
trait Manager {
    #[zbus(property)]
    fn auth_mode(&self) -> zbus::Result<String>;

    #[zbus(property)]
    fn set_auth_mode(&self, mode: &str) -> zbus::Result<()>;
}

async fn set(connection: &Connection, mode: Mode) -> zbus::Result<()> {
    let wanted = if mode == Mode::KnownOnly {
        DISABLED
    } else {
        ENABLED
    };
    let manager = ManagerProxy::builder(connection)
        .cache_properties(CacheProperties::No)
        .build()
        .await?;
    if manager.auth_mode().await? != wanted {
        manager.set_auth_mode(wanted).await?;
    }
    Ok(())
}

async fn running(connection: &Connection) -> zbus::Result<bool> {
    Ok(DBusProxy::new(connection)
        .await?
        .name_has_owner(BusName::from_static_str(BOLT)?)
        .await?)
}

/// Keeps boltd from connecting Thunderbolt devices by itself in
/// [`Mode::KnownOnly`], where portguard decides on them. boltd keeps the
/// setting, so it holds from the next start on before portguard runs. Only
/// that mode starts boltd to say so; the others wait until it runs.
pub async fn follow(connection: Connection, mut mode: watch::Receiver<Mode>) -> zbus::Result<()> {
    if !Path::new(THUNDERBOLT).exists() {
        return Ok(());
    }
    let mut owners = DBusProxy::new(&connection)
        .await?
        .receive_name_owner_changed_with_args(&[(0, BOLT)])
        .await?;
    loop {
        let wanted = *mode.borrow_and_update();
        if (wanted == Mode::KnownOnly || running(&connection).await?)
            && let Err(error) = set(&connection, wanted).await
        {
            eprintln!("Couldn't tell boltd how to treat Thunderbolt devices: {error}");
        }
        loop {
            tokio::select! {
                changed = mode.changed() => match changed {
                    Ok(()) => break,
                    Err(_) => return Ok(()),
                },
                Some(owner) = owners.next() => {
                    let wanted = *mode.borrow();
                    if owner.args()?.new_owner().is_some()
                        && let Err(error) = set(&connection, wanted).await
                    {
                        eprintln!("Couldn't tell boltd how to treat Thunderbolt devices: {error}");
                    }
                }
            }
        }
    }
}
