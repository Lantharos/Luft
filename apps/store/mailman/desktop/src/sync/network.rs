use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use futures_util::StreamExt;
use luft_app::dbus;
use zbus::message::Type;
use zbus::{MatchRule, MessageStream, Proxy};

use super::Engine;

const PORTAL: &str = "org.freedesktop.portal.Desktop";
const PORTAL_PATH: &str = "/org/freedesktop/portal/desktop";
const NETWORK_MONITOR: &str = "org.freedesktop.portal.NetworkMonitor";
const OFFLINE_RETRY: Duration = Duration::from_secs(15 * 60);

#[derive(Clone)]
pub struct Network(Arc<AtomicBool>);

impl Network {
    pub fn new() -> Self {
        Self(Arc::new(AtomicBool::new(true)))
    }

    pub fn offline(&self) -> bool {
        !self.0.load(Ordering::Acquire)
    }

    /// How long to leave a server alone after it couldn't be reached. Without a
    /// network there's little point in trying, and its return ends the wait.
    pub fn patience(&self, wait: Duration) -> Duration {
        if self.offline() { OFFLINE_RETRY } else { wait }
    }
}

async fn follow(engine: &Engine) -> Result<(), String> {
    let connection = dbus::session().await?;
    let monitor = Proxy::new(connection, PORTAL, PORTAL_PATH, NETWORK_MONITOR)
        .await
        .map_err(dbus::failed)?;
    let changed = MatchRule::builder()
        .msg_type(Type::Signal)
        .path(PORTAL_PATH)
        .interface(NETWORK_MONITOR)
        .member("changed")
        .build()
        .map_err(dbus::failed)?;
    let mut changes = MessageStream::for_match_rule(changed, connection, None)
        .await
        .map_err(dbus::failed)?;
    let available = &engine.shared.network.0;
    available.store(
        monitor
            .call("GetAvailable", &())
            .await
            .map_err(dbus::failed)?,
        Ordering::Release,
    );
    while changes.next().await.is_some() {
        let online = monitor
            .call("GetAvailable", &())
            .await
            .map_err(dbus::failed)?;
        available.store(online, Ordering::Release);
        if online {
            engine.refresh();
        }
    }
    Ok(())
}

pub fn start(engine: Engine) {
    luft_app::spawn(async move {
        if let Err(error) = follow(&engine).await {
            engine.shared.network.0.store(true, Ordering::Release);
            eprintln!("mailman: can't follow network changes: {error}");
        }
    });
}
