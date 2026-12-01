use std::time::Duration;

use anyhow::Result;
use luft_dbus_macros::introspect;
use zbus::{Connection, OwnedObjectPath, proxy};

const SIGKILL: i32 = 9;
const ENDING: Duration = Duration::from_secs(10);
const LOOK_EVERY: Duration = Duration::from_millis(100);

#[introspect]
#[proxy(
    interface = "org.freedesktop.login1.Manager",
    default_service = "org.freedesktop.login1",
    default_path = "/org/freedesktop/login1"
)]
pub trait Manager {
    fn list_users(&self) -> zbus::Result<Vec<(u32, String, OwnedObjectPath)>>;

    fn terminate_user(&self, uid: u32) -> zbus::Result<()>;

    fn kill_user(&self, uid: u32, signal_number: i32) -> zbus::Result<()>;

    #[zbus(signal)]
    fn user_removed(&self, uid: u32, path: OwnedObjectPath) -> zbus::Result<()>;
}

async fn signed_in(manager: &ManagerProxy<'_>, uid: u32) -> Result<bool> {
    Ok(manager
        .list_users()
        .await?
        .iter()
        .any(|(user, ..)| *user == uid))
}

async fn gone_within(manager: &ManagerProxy<'_>, uid: u32, time: Duration) -> Result<bool> {
    let deadline = tokio::time::Instant::now() + time;
    while signed_in(manager, uid).await? {
        if tokio::time::Instant::now() >= deadline {
            return Ok(false);
        }
        tokio::time::sleep(LOOK_EVERY).await;
    }
    Ok(true)
}

/// Ends every session of `uid` and waits until none of its programs is left, killing those
/// that don't stop in time.
pub async fn end(connection: &Connection, uid: u32) -> Result<()> {
    let manager = ManagerProxy::new(connection).await?;
    if !signed_in(&manager, uid).await? {
        return Ok(());
    }
    manager.terminate_user(uid).await?;
    if gone_within(&manager, uid, ENDING).await? {
        return Ok(());
    }
    manager.kill_user(uid, SIGKILL).await?;
    if !gone_within(&manager, uid, ENDING).await? {
        anyhow::bail!("The account {uid} still has programs running");
    }
    Ok(())
}
