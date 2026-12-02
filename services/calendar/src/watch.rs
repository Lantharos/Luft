use std::pin::pin;
use std::sync::Arc;

use futures_util::StreamExt;
use luft_accounts::client::{self, Signal};
use zbus::{Connection, Proxy};

use crate::hub::Hub;

const CONNECTED_GLOBAL: u32 = 70;

/// Brings calendars up to date when accounts change, the network comes back
/// and the computer wakes up.
pub fn follow(hub: &Arc<Hub>, system: Connection) {
    tokio::spawn(accounts(hub.clone()));
    tokio::spawn(network(hub.clone(), system.clone()));
    tokio::spawn(wake(hub.clone(), system));
}

async fn accounts(hub: Arc<Hub>) {
    let Ok(signals) = client::signals().await else {
        return;
    };
    let mut signals = pin!(signals);
    while let Some(signal) = signals.next().await {
        if matches!(signal, Signal::Accounts) {
            hub.poke.notify_one();
        }
    }
}

async fn network(hub: Arc<Hub>, system: Connection) {
    let following = async {
        let manager = Proxy::new(
            &system,
            "org.freedesktop.NetworkManager",
            "/org/freedesktop/NetworkManager",
            "org.freedesktop.NetworkManager",
        )
        .await?;
        let mut changes = manager.receive_signal("StateChanged").await?;
        while let Some(change) = changes.next().await {
            if change.body().deserialize::<u32>()? == CONNECTED_GLOBAL {
                hub.refresh();
            }
        }
        zbus::Result::Ok(())
    };
    if let Err(error) = following.await {
        eprintln!("Not following the network: {error}");
    }
}

async fn wake(hub: Arc<Hub>, system: Connection) {
    let following = async {
        let login = Proxy::new(
            &system,
            "org.freedesktop.login1",
            "/org/freedesktop/login1",
            "org.freedesktop.login1.Manager",
        )
        .await?;
        let mut sleeps = login.receive_signal("PrepareForSleep").await?;
        while let Some(sleep) = sleeps.next().await {
            if !sleep.body().deserialize::<bool>()? {
                hub.refresh();
            }
        }
        zbus::Result::Ok(())
    };
    if let Err(error) = following.await {
        eprintln!("Not following sleep: {error}");
    }
}
