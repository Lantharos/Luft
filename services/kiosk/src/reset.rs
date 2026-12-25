use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result};
use luft_dbus_macros::introspect;
use luft_policy::KIOSK_LEFT;
use tokio::sync::Mutex;
use tokio::time::Instant;
use zbus::{Connection, OwnedObjectPath, proxy};

use crate::account::Account;
use crate::{home, logind, unlocked};

const SKELETON: &str = "/etc/skel";
const LOGIN_SCREEN: &str = "greetd.service";
const QUICKEST: Duration = Duration::from_secs(10);

#[introspect]
#[proxy(
    interface = "org.freedesktop.systemd1.Manager",
    default_service = "org.freedesktop.systemd1",
    default_path = "/org/freedesktop/systemd1"
)]
pub trait Systemd {
    fn start_unit(&self, name: &str, mode: &str) -> zbus::Result<OwnedObjectPath>;

    fn restart_unit(&self, name: &str, mode: &str) -> zbus::Result<OwnedObjectPath>;

    fn reload(&self) -> zbus::Result<()>;
}

/// Starts the kiosk over, one reset at a time and at most one every ten seconds, so a kiosk
/// app that can't start never keeps the computer busy.
#[derive(Default)]
pub struct Resets {
    last: Mutex<Option<Instant>>,
}

pub fn left() -> bool {
    Path::new(KIOSK_LEFT).exists()
}

impl Resets {
    /// Ends the kiosk's session, clears its home back to the skeleton and signs it in again,
    /// unless a reset is under way already.
    pub async fn run(self: Arc<Self>, connection: Connection, account: Account) {
        let Ok(mut last) = self.last.try_lock() else {
            return;
        };
        if let Some(previous) = *last {
            tokio::time::sleep_until(previous + QUICKEST).await;
        }
        if let Err(error) = reset(&connection, &account).await {
            eprintln!("Couldn't start the kiosk over: {error:#}");
        }
        *last = Some(Instant::now());
    }
}

async fn reset(connection: &Connection, account: &Account) -> Result<()> {
    logind::end(connection, account.uid).await?;
    if left() {
        return Ok(());
    }
    let (home, uid, gid) = (account.home.clone(), account.uid, account.gid);
    tokio::task::spawn_blocking(move || home::reset(&home, Path::new(SKELETON), (uid, gid)))
        .await?
        .with_context(|| format!("Clearing {}", account.home.display()))?;
    unlocked::lock(account.uid).await?;
    SystemdProxy::new(connection)
        .await?
        .restart_unit(LOGIN_SCREEN, "replace")
        .await?;
    Ok(())
}
