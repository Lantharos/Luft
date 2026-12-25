//! What happens to running machines when the session ends: they sleep, so
//! nothing that ran in them is lost, and those that can't shut down as their
//! power button would. Their processes only end after this service, and it
//! gets as long as `luft-machines.service` and `user@.service` allow.

use std::sync::Arc;

use futures_util::future::join_all;

use super::{Hub, lifecycle, saving};
use crate::systemd::ManagerProxy;

async fn ending(hub: &Hub) -> zbus::Result<bool> {
    let state = ManagerProxy::new(&hub.bus).await?.system_state().await?;
    Ok(state == "stopping")
}

async fn put_away(hub: &Arc<Hub>, id: &str) {
    if saving::sleep(hub, id).await.is_ok() {
        return;
    }
    if let Err(error) = lifecycle::stop(hub, id, false).await {
        eprintln!("{id} couldn't be shut down: {error:#}");
    }
}

/// Puts every running machine away if the service is stopped because the
/// session ends. When only the service restarts, they keep running.
pub async fn session_ended(hub: &Arc<Hub>) {
    if !ending(hub).await.unwrap_or(false) {
        return;
    }
    let ids = hub.ids();
    let running = ids
        .iter()
        .filter(|id| hub.run(id).is_ok_and(|run| run.is_some()));
    join_all(running.map(|id| put_away(hub, id))).await;
}
