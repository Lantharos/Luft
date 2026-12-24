use futures_util::StreamExt;
use luft_dbus_macros::introspect;
use zbus::Variant;
use zbus::object_server::{InterfaceRef, SignalEmitter};
use zbus::proxy::CacheProperties;
use zbus::{Connection, interface, proxy};

use crate::properties;

pub const PATH: &str = "/org/gnome/SessionManager/Presence";
const INTERFACE: &str = "org.gnome.SessionManager.Presence";
const AVAILABLE: u32 = 0;
const IDLE: u32 = 3;

#[derive(Default)]
pub struct Presence {
    status: u32,
    status_text: String,
}

#[introspect]
#[interface(name = "org.gnome.SessionManager.Presence")]
impl Presence {
    #[zbus(name = "SetStatus")]
    async fn request_status(
        &mut self,
        status: u32,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> zbus::fdo::Result<()> {
        Ok(self.change_status(status, &emitter).await?)
    }

    #[zbus(name = "SetStatusText")]
    async fn request_status_text(
        &mut self,
        text: String,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> zbus::fdo::Result<()> {
        Ok(self.change_status_text(text, &emitter).await?)
    }

    #[zbus(property(emits_changed_signal = "false"), name = "status")]
    fn status(&self) -> u32 {
        self.status
    }

    #[zbus(property, name = "status")]
    async fn set_status(
        &mut self,
        status: u32,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> zbus::Result<()> {
        self.change_status(status, &emitter).await
    }

    #[zbus(property(emits_changed_signal = "false"), name = "status-text")]
    fn status_text(&self) -> &str {
        &self.status_text
    }

    #[zbus(property, name = "status-text")]
    async fn set_status_text(
        &mut self,
        text: String,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> zbus::Result<()> {
        self.change_status_text(text, &emitter).await
    }

    #[zbus(signal, name = "StatusChanged")]
    async fn announce_status(emitter: &SignalEmitter<'_>, status: u32) -> zbus::Result<()>;

    #[zbus(signal, name = "StatusTextChanged")]
    async fn announce_status_text(emitter: &SignalEmitter<'_>, text: &str) -> zbus::Result<()>;
}

impl Presence {
    async fn change_status(
        &mut self,
        status: u32,
        emitter: &SignalEmitter<'_>,
    ) -> zbus::Result<()> {
        if status == self.status {
            return Ok(());
        }
        self.status = status;
        Self::announce_status(emitter, status).await?;
        properties::changed(emitter, INTERFACE, "status", Variant::from(status)).await
    }

    async fn change_status_text(
        &mut self,
        text: String,
        emitter: &SignalEmitter<'_>,
    ) -> zbus::Result<()> {
        if text == self.status_text {
            return Ok(());
        }
        self.status_text = text;
        Self::announce_status_text(emitter, &self.status_text).await?;
        properties::changed(
            emitter,
            INTERFACE,
            "status-text",
            Variant::from(&self.status_text),
        )
        .await
    }
}

#[introspect]
#[proxy(
    interface = "com.lantharos.Kestrel.Idle",
    default_service = "com.lantharos.Kestrel",
    default_path = "/com/lantharos/Kestrel/Idle"
)]
pub trait IdleMonitor {
    #[zbus(no_autostart)]
    fn is_idle(&self) -> zbus::Result<bool>;

    #[zbus(no_autostart)]
    fn seconds(&self) -> zbus::Result<u32>;

    #[zbus(signal)]
    fn changed(&self) -> zbus::Result<()>;
}

pub async fn idle_monitor(connection: &Connection) -> zbus::Result<IdleMonitorProxy<'static>> {
    IdleMonitorProxy::builder(connection)
        .cache_properties(CacheProperties::No)
        .build()
        .await
}

pub async fn follow_idle(
    monitor: IdleMonitorProxy<'static>,
    presence: InterfaceRef<Presence>,
) -> zbus::Result<()> {
    let mut changes = monitor.receive_changed().await?;
    let mut owners = monitor.inner().receive_owner_changed().await?;
    let mut present = zbus::fdo::DBusProxy::new(monitor.inner().connection())
        .await?
        .name_has_owner(monitor.inner().destination().clone())
        .await?;
    let mut idle = false;
    loop {
        let current = present && monitor.is_idle().await.unwrap_or(false);
        if idle != current {
            idle = current;
            presence
                .get_mut()
                .await
                .change_status(
                    if idle { IDLE } else { AVAILABLE },
                    presence.signal_emitter(),
                )
                .await?;
        }
        tokio::select! {
            Some(owner) = owners.next() => present = owner.is_some(),
            Some(_) = changes.next() => {}
            else => return Ok(()),
        }
    }
}
