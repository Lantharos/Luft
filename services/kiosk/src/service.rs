use std::fs;
use std::sync::{Arc, Mutex};

use luft_dbus::polkit;
use luft_dbus_macros::introspect;
use luft_policy::{KIOSK_LEFT, Policy};
use zbus::fdo::DBusProxy;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, interface};

use crate::account::Account;
use crate::logind;
use crate::reset::{Resets, left};
use crate::unlocked;

pub const NAME: &str = "com.lantharos.Kiosk1";
pub const PATH: &str = "/com/lantharos/Kiosk1";
const MANAGE: &str = "com.lantharos.kiosk.manage";
const ROOT: u32 = 0;

luft_dbus::errors!("com.lantharos.Kiosk1.Error" {
    NoKiosk,
    NotConfined,
});

/// What the service and its calls share: the policy as it is now, and the kiosk's resets.
pub struct Kiosk {
    pub policy: Arc<Mutex<Policy>>,
    pub resets: Arc<Resets>,
}

impl Kiosk {
    /// The kiosk's account while the policy has a kiosk and no administrator left it.
    pub fn account(policy: &Policy) -> Option<Account> {
        let (name, _) = policy.kiosk.running()?;
        Account::named(name).filter(|_| !left())
    }

    fn running(&self) -> Result<Account, Error> {
        Self::account(&self.policy.lock().expect("policy lock")).ok_or_else(|| {
            Error::NoKiosk("This computer isn't showing a kiosk right now.".to_owned())
        })
    }
}

async fn caller(connection: &Connection, header: &Header<'_>) -> Result<u32, Error> {
    let sender = header
        .sender()
        .ok_or_else(|| Error::NotAuthorized("The call has no sender.".to_owned()))?;
    Ok(DBusProxy::new(connection)
        .await?
        .get_connection_unix_user(sender.clone().into())
        .await
        .map_err(zbus::Error::from)?)
}

#[introspect]
#[interface(name = "com.lantharos.Kiosk1")]
impl Kiosk {
    /// Asks for an administrator, so the escape from a kiosk or one-app session can offer its
    /// choices; the answer holds for the calls that follow for a few minutes.
    async fn authorize(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MANAGE).await?;
        Ok(())
    }

    /// Ends the kiosk's session and shows the login screen, which doesn't sign the kiosk in
    /// again until the computer starts again.
    async fn leave(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MANAGE).await?;
        let account = self.running()?;
        fs::write(KIOSK_LEFT, "").map_err(|error| Error::Failed(error.to_string()))?;
        let connection = connection.clone();
        tokio::spawn(async move {
            if let Err(error) = logind::end(&connection, account.uid).await {
                eprintln!("Couldn't end the kiosk's session: {error:#}");
            }
        });
        Ok(())
    }

    /// Lets the caller's confined account run every app, until it signs out or locks again.
    async fn unlock(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MANAGE).await?;
        let uid = caller(connection, &header).await?;
        let confined = Account::by_uid(uid).is_some_and(|account| {
            self.policy
                .lock()
                .expect("policy lock")
                .confines(&account.name)
                .is_some()
        });
        if !confined {
            return Err(Error::NotConfined(
                "Only kiosk and one-app accounts can be unlocked.".to_owned(),
            ));
        }
        unlocked::unlock(uid).await?;
        Ok(())
    }

    /// Confines the caller's account again.
    async fn lock(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        unlocked::lock(caller(connection, &header).await?).await?;
        Ok(())
    }

    /// Sent whenever a security key or smart card an administrator of this computer enrolled is
    /// plugged in, put in a reader or tapped onto one.
    #[zbus(signal)]
    pub async fn administrator_arrived(emitter: &SignalEmitter<'_>) -> zbus::Result<()>;

    /// Starts the kiosk over clean. The kiosk itself and root may, anyone else needs an
    /// administrator.
    async fn restart(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let account = self.running()?;
        let uid = caller(connection, &header).await?;
        if uid != ROOT && uid != account.uid {
            polkit::authorize(connection, &header, MANAGE).await?;
        }
        tokio::spawn(self.resets.clone().run(connection.clone(), account));
        Ok(())
    }
}
