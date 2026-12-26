use std::time::Duration;

use anyhow::Result;
use futures_util::StreamExt;
use luft_dbus_macros::introspect;
use zbus::{Connection, OwnedObjectPath, proxy};

const SIGKILL: i32 = 9;
const ENDING: Duration = Duration::from_secs(10);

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
    let mut removed = manager.receive_user_removed().await?;
    if !signed_in(manager, uid).await? {
        return Ok(true);
    }
    let waiting = async {
        while let Some(signal) = removed.next().await {
            if signal.args().is_ok_and(|args| args.uid == uid) {
                return true;
            }
        }
        false
    };
    Ok(tokio::time::timeout(time, waiting).await.unwrap_or(false))
}

pub async fn using(connection: &Connection, uid: u32) -> Result<bool> {
    signed_in(&ManagerProxy::new(connection).await?, uid).await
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
    let killed = manager.kill_user(uid, SIGKILL).await;
    if !gone_within(&manager, uid, ENDING).await? {
        killed?;
        anyhow::bail!("The account {uid} still has programs running");
    }
    Ok(())
}
