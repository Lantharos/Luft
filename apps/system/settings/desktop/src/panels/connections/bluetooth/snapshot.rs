use luft_app::dbus::objects::{Object, Objects};
use serde::Serialize;

use super::{ADAPTER, BATTERY, DEVICE};

const BLOCKED: &str = "off-blocked";

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Adapter {
    pub path: String,
    pub powered: bool,
    pub blocked: bool,
    pub discovering: bool,
    discoverable: bool,
    discoverable_timeout: u32,
    name: String,
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "lowercase")]
enum BluetoothDeviceKind {
    Headphones,
    Speaker,
    Mouse,
    Keyboard,
    Gamepad,
    Phone,
    Computer,
    Tablet,
    Display,
    Printer,
    Camera,
    Other,
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct BluetoothDevice {
    path: String,
    name: String,
    address: String,
    kind: BluetoothDeviceKind,
    connected: bool,
    trusted: bool,
    battery: Option<u8>,
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Bluetooth {
    pub adapter: Option<Adapter>,
    hardware_blocked: bool,
    paired: Vec<BluetoothDevice>,
    nearby: Vec<BluetoothDevice>,
}

fn kind(icon: &str) -> BluetoothDeviceKind {
    match icon {
        "audio-headset" | "audio-headphones" => BluetoothDeviceKind::Headphones,
        "audio-card" | "audio-speakers" => BluetoothDeviceKind::Speaker,
        "input-mouse" => BluetoothDeviceKind::Mouse,
        "input-keyboard" => BluetoothDeviceKind::Keyboard,
        "input-gaming" => BluetoothDeviceKind::Gamepad,
        "phone" => BluetoothDeviceKind::Phone,
        "computer" => BluetoothDeviceKind::Computer,
        "input-tablet" => BluetoothDeviceKind::Tablet,
        "video-display" => BluetoothDeviceKind::Display,
        "printer" => BluetoothDeviceKind::Printer,
        "camera-photo" | "camera-video" => BluetoothDeviceKind::Camera,
        _ => BluetoothDeviceKind::Other,
    }
}

fn device(objects: &Objects, device: &Object, name: String) -> BluetoothDevice {
    BluetoothDevice {
        path: device.path.to_owned(),
        name,
        address: device.get("Address").unwrap_or_default(),
        kind: kind(&device.get::<String>("Icon").unwrap_or_default()),
        connected: device.flag("Connected"),
        trusted: device.flag("Trusted"),
        battery: objects
            .get(device.path, BATTERY)
            .and_then(|battery| battery.get("Percentage")),
    }
}

fn adapter(object: Object) -> Adapter {
    Adapter {
        path: object.path.to_owned(),
        powered: object.flag("Powered"),
        blocked: object.get::<String>("PowerState").as_deref() == Some(BLOCKED),
        discovering: object.flag("Discovering"),
        discoverable: object.flag("Discoverable"),
        discoverable_timeout: object.get("DiscoverableTimeout").unwrap_or(0),
        name: object.get("Alias").unwrap_or_default(),
    }
}

pub fn build(objects: &Objects) -> Bluetooth {
    let adapter = objects
        .implementing(ADAPTER)
        .min_by_key(|adapter| adapter.path)
        .map(adapter);
    let mut paired = Vec::new();
    let mut nearby = Vec::new();
    let owned = objects.implementing(DEVICE).filter(|device| {
        adapter.as_ref().map(|adapter| adapter.path.as_str()) == device.link("Adapter").as_deref()
    });
    for object in owned {
        if object.flag("Paired") || object.flag("Bonded") {
            paired.push(device(
                objects,
                &object,
                object.get("Alias").unwrap_or_default(),
            ));
        } else if let Some(name) = object.get::<String>("Name")
            && object.get::<i16>("RSSI").is_some()
        {
            nearby.push(device(objects, &object, name));
        }
    }
    paired.sort_by_cached_key(|device| (!device.connected, device.name.to_lowercase()));
    nearby.sort_by_cached_key(|device| device.name.to_lowercase());
    Bluetooth {
        adapter,
        hardware_blocked: super::rfkill::hard_blocked(),
        paired,
        nearby,
    }
}
