use std::fs;
use std::sync::Mutex;

use luft_app::Commands;
use luft_app::dbus::{self, failed};
use sabine::SabineWindow;
use serde::{Deserialize, Serialize};
use specta::Type;
use zbus::Proxy;

const SERVICE: &str = "org.freedesktop.NetworkManager";
const DEVICE: &str = "org.freedesktop.NetworkManager.Device";

static INTERFACES: Mutex<Vec<(String, String)>> = Mutex::new(Vec::new());

#[derive(Deserialize, Type)]
struct TrafficOf {
    device: String,
}

#[derive(Serialize, Type)]
pub struct Traffic {
    received: u64,
    sent: u64,
}

fn known(device: &str) -> Result<Option<String>, String> {
    Ok(INTERFACES
        .lock()
        .map_err(failed)?
        .iter()
        .find(|(path, _)| path == device)
        .map(|(_, name)| name.clone()))
}

async fn interface(device: &str) -> Result<String, String> {
    if let Some(name) = known(device)? {
        return Ok(name);
    }
    let proxy = Proxy::new(dbus::system().await?, SERVICE, device, DEVICE)
        .await
        .map_err(failed)?;
    let name: String = proxy.get_property("Interface").await.map_err(failed)?;
    INTERFACES
        .lock()
        .map_err(failed)?
        .push((device.to_owned(), name.clone()));
    Ok(name)
}

fn counter(interface: &str, name: &str) -> Result<u64, String> {
    fs::read_to_string(format!("/sys/class/net/{interface}/statistics/{name}"))
        .map_err(failed)?
        .trim()
        .parse()
        .map_err(failed)
}

async fn traffic(TrafficOf { device }: TrafficOf) -> Result<Traffic, String> {
    sample(&device).await
}

pub async fn sample(device: &str) -> Result<Traffic, String> {
    let interface = interface(device).await?;
    Ok(Traffic {
        received: counter(&interface, "rx_bytes")?,
        sent: counter(&interface, "tx_bytes")?,
    })
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window.command_async("network_traffic", traffic)
}
