pub mod actions;
pub mod agent;
pub mod rfkill;
pub mod signals;
mod snapshot;
mod watch;
pub mod windows;

use luft_app::dbus;
use luft_app::dbus::objects::Objects;
use luft_app::{Commands, Empty, Events};
use luft_i18n::t;
use sabine::{AppEvent, SabineWindow};
use serde::Deserialize;
use zbus::fdo::DBusProxy;
use zbus::names::BusName;

use super::network;
use snapshot::{Adapter, Bluetooth};
use specta::Type;

use crate::L10N;

const REQUEST: AppEvent<agent::PairingRequest> = AppEvent::new("bluetooth.request");
const CANCEL: AppEvent<()> = AppEvent::new("bluetooth.cancel");
impl agent::Prompt for Events {
    fn request(&self, request: agent::PairingRequest) {
        self.emit(REQUEST, request);
    }
    fn cancel(&self) {
        self.emit(CANCEL, ());
    }
}

const SERVICE: &str = "org.bluez";
const ADAPTER: &str = "org.bluez.Adapter1";
const DEVICE: &str = "org.bluez.Device1";
const BATTERY: &str = "org.bluez.Battery1";

#[derive(Deserialize, Type)]
struct Powered {
    enabled: bool,
}

#[derive(Deserialize, Type)]
struct Follow {
    followed: bool,
}

#[derive(Deserialize, Type)]
struct BluetoothTarget {
    device: String,
}

#[derive(Deserialize, Type)]
struct DeviceTrust {
    device: String,
    trusted: bool,
}

#[derive(Deserialize, Type)]
struct Visibility {
    visible: bool,
    timeout: u32,
}

#[derive(Deserialize, Type)]
struct PairingAnswer {
    id: u32,
    value: Option<String>,
}

pub async fn bluetooth() -> Result<Bluetooth, String> {
    Ok(snapshot::build(
        &Objects::fetch(dbus::system().await?, SERVICE, "/").await?,
    ))
}

async fn running(connection: &zbus::Connection) -> Option<bool> {
    let bus = DBusProxy::new(connection).await.ok()?;
    bus.name_has_owner(BusName::from_static_str(SERVICE).ok()?)
        .await
        .ok()
}

pub async fn present() -> bool {
    if rfkill::hard_blocked() {
        return true;
    }
    let Ok(connection) = dbus::system().await else {
        return false;
    };
    running(connection).await.unwrap_or(false)
        && Objects::fetch(connection, SERVICE, "/")
            .await
            .is_ok_and(|objects| objects.implementing(ADAPTER).next().is_some())
}

pub async fn adapter() -> Result<Adapter, String> {
    bluetooth()
        .await?
        .adapter
        .ok_or_else(|| t!(L10N, "desktop-bluetooth-no-adapter"))
}

async fn open(events: Events, Empty {}: Empty) -> Result<Bluetooth, String> {
    watch::open(&events);
    if let Err(error) = agent::register(&events).await {
        eprintln!("bluetooth: {error}");
    }
    let bluetooth = bluetooth().await?;
    if let Some(adapter) = &bluetooth.adapter {
        actions::browse(adapter).await;
    }
    Ok(bluetooth)
}

async fn follow(events: Events, Follow { followed }: Follow) -> Result<Bluetooth, String> {
    watch::follow(&events, followed);
    bluetooth().await
}

async fn close(events: Events, Empty {}: Empty) -> Result<(), String> {
    watch::close();
    agent::unregister(&events).await;
    if let Some(adapter) = bluetooth().await?.adapter {
        actions::stop_browsing(&adapter).await;
    }
    Ok(())
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&REQUEST)
        .bridge_event(&CANCEL)
        .bridge_event(&watch::CHANGED)
        .with_async("bluetooth_open", events, open)
        .with_async("bluetooth_close", events, close)
        .with_async("bluetooth_follow", events, follow)
        .command_async("bluetooth_set_powered", |Powered { enabled }| async move {
            actions::set_powered(&adapter().await?, enabled).await
        })
        .command_async(
            "bluetooth_connect",
            |BluetoothTarget { device }| async move { actions::connect(&device).await },
        )
        .command_async(
            "bluetooth_disconnect",
            |BluetoothTarget { device }| async move { actions::disconnect(&device).await },
        )
        .command_async("bluetooth_pair", |BluetoothTarget { device }| async move {
            actions::pair(&device).await
        })
        .command_async(
            "bluetooth_cancel_pairing",
            |BluetoothTarget { device }| async move { actions::cancel_pairing(&device).await },
        )
        .command_async(
            "bluetooth_forget",
            |BluetoothTarget { device }| async move { actions::forget(&device).await },
        )
        .command_async(
            "bluetooth_set_trusted",
            |DeviceTrust { device, trusted }| async move {
                actions::set_trusted(&device, trusted).await
            },
        )
        .command_async(
            "bluetooth_set_visible",
            |Visibility { visible, timeout }| async move {
                actions::set_visible(&adapter().await?, visible, timeout).await
            },
        )
        .command_async("bluetooth_windows", |Empty {}| windows::waiting())
        .command_async("bluetooth_import_windows", |Empty {}| windows::import())
        .command("bluetooth_answer", |PairingAnswer { id, value }| {
            agent::answer(id, value);
            Ok(())
        })
}
