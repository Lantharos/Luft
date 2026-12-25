use std::collections::HashMap;

use luft_dbus_macros::introspect;
use zbus::OwnedObjectPath;
use zbus::fdo::DBusProxy;
use zbus::{Connection, proxy};

const SESSION_TARGET: &str = "luft-session.target";
const UNAVAILABLE: u32 = 0;
const CHALLENGE: u32 = 2;
const AVAILABLE: u32 = 3;

#[derive(Clone, Copy)]
pub enum Power {
    Off,
    Reboot,
    Suspend,
}

#[introspect]
#[proxy(
    interface = "org.freedesktop.login1.Manager",
    default_service = "org.freedesktop.login1",
    default_path = "/org/freedesktop/login1"
)]
trait Login {
    fn get_session(&self, id: &str) -> zbus::Result<OwnedObjectPath>;
    fn can_power_off(&self) -> zbus::Result<String>;
    fn can_reboot(&self) -> zbus::Result<String>;
    fn can_suspend(&self) -> zbus::Result<String>;
    fn power_off(&self, interactive: bool) -> zbus::Result<()>;
    fn reboot(&self, interactive: bool) -> zbus::Result<()>;
    fn suspend(&self, interactive: bool) -> zbus::Result<()>;
    fn set_reboot_to_firmware_setup(&self, enable: bool) -> zbus::Result<()>;
}

#[introspect]
#[proxy(
    interface = "org.freedesktop.systemd1.Manager",
    default_service = "org.freedesktop.systemd1",
    default_path = "/org/freedesktop/systemd1"
)]
trait Systemd {
    fn stop_unit(&self, name: &str, mode: &str) -> zbus::Result<OwnedObjectPath>;

    #[zbus(no_autostart)]
    fn set_environment(&self, assignments: &[String]) -> zbus::Result<()>;
}

/// Where logind keeps this process's session. Changes are only announced
/// there, never under `session/auto`.
pub async fn session_path(system: &Connection) -> zbus::Result<OwnedObjectPath> {
    LoginProxy::new(system).await?.get_session("auto").await
}

pub async fn availability(system: &Connection, action: Power) -> zbus::Result<u32> {
    let login = LoginProxy::new(system).await?;
    let answer = match action {
        Power::Off => login.can_power_off().await?,
        Power::Reboot => login.can_reboot().await?,
        Power::Suspend => login.can_suspend().await?,
    };
    Ok(match answer.as_str() {
        "yes" => AVAILABLE,
        "challenge" => CHALLENGE,
        _ => UNAVAILABLE,
    })
}

pub async fn perform(system: &Connection, action: Power) -> zbus::Result<()> {
    let login = LoginProxy::new(system).await?;
    match action {
        Power::Off => login.power_off(true).await,
        Power::Reboot => login.reboot(true).await,
        Power::Suspend => login.suspend(true).await,
    }
}

pub async fn reboot_to_firmware(system: &Connection) -> zbus::Result<()> {
    let login = LoginProxy::new(system).await?;
    login.set_reboot_to_firmware_setup(true).await?;
    let restarted = login.reboot(true).await;
    if restarted.is_err() {
        login.set_reboot_to_firmware_setup(false).await?;
    }
    restarted
}

pub async fn stop_session(session: &Connection) -> zbus::Result<()> {
    SystemdProxy::new(session)
        .await?
        .stop_unit(SESSION_TARGET, "replace")
        .await
        .map(drop)
}

pub async fn export_environment(session: &Connection, name: &str, value: &str) {
    let shared = async {
        DBusProxy::new(session)
            .await?
            .update_activation_environment(HashMap::from([(name, value)]))
            .await?;
        SystemdProxy::new(session)
            .await?
            .set_environment(&[format!("{name}={value}")])
            .await
    };
    if let Err(error) = shared.await {
        eprintln!("Could not share {name} with the session: {error}");
    }
}
