use super::value;
use gio::{DBusCallFlags, DBusConnection, glib::Variant};
use serde_json::{Value, json};

const DEVICE: &str = "org.freedesktop.NetworkManager.Device";
const ACTIVE: &str = "org.freedesktop.NetworkManager.Connection.Active";
const SETTINGS: &str = "org.freedesktop.NetworkManager.Settings.Connection";

async fn get(
    connection: &DBusConnection,
    name: &str,
    path: &str,
    interface: &str,
    method: &str,
) -> Option<Variant> {
    connection
        .call_future(
            Some(name),
            path,
            interface,
            method,
            None,
            None,
            DBusCallFlags::NO_AUTO_START,
            5000,
        )
        .await
        .ok()
        .map(|result| result.child_value(0))
}

pub async fn snapshot(connection: &DBusConnection, name: &str, root: &str) -> Option<Value> {
    let objects = get(
        connection,
        name,
        "/org/freedesktop",
        "org.freedesktop.DBus.ObjectManager",
        "GetManagedObjects",
    )
    .await?;
    let mut devices = Vec::new();
    let mut active = std::collections::BTreeMap::new();
    let mut status = None;
    for entry in objects.iter() {
        let path = entry.child_value(0).str()?.to_owned();
        for interface in entry.child_value(1).iter() {
            match interface.child_value(0).str()? {
                DEVICE => devices.push((path.clone(), value::to_json(&interface.child_value(1)))),
                ACTIVE => {
                    active.insert(path.clone(), value::to_json(&interface.child_value(1)));
                }
                key if key == name && path == root => {
                    status = Some(value::to_json(&interface.child_value(1)))
                }
                _ => {}
            }
        }
    }
    let status = status?;
    let mut profiles = Vec::new();
    let mut wireless = false;
    for (device, info) in devices {
        let wifi = info["DeviceType"] == 2;
        wireless |= wifi;
        if !wifi && info["DeviceType"] != 1 {
            continue;
        }
        let current = info["ActiveConnection"]
            .as_str()
            .and_then(|path| active.get(path));
        let Some(paths) = info["AvailableConnections"].as_array() else {
            continue;
        };
        for path in paths {
            let Some(path) = path.as_str() else {
                continue;
            };
            let selected = current.filter(|item| item["Connection"] == path);
            let title = if let Some(profile) = selected {
                profile["Id"].as_str()?.to_owned()
            } else {
                let Some(settings) = get(connection, name, path, SETTINGS, "GetSettings").await
                else {
                    continue;
                };
                let data = value::to_json(&settings);
                let Some(title) = data["connection"]["id"].as_str() else {
                    continue;
                };
                title.to_owned()
            };
            profiles.push(json!({
                "device":device,
                "path":path,
                "title":title,
                "wifi":wifi,
                "active":selected.is_some(),
                "connecting":selected.is_some_and(|item|item["State"]==1)
            }));
        }
    }
    Some(json!({
        "radio":wireless&&status["WirelessHardwareEnabled"]==true,
        "wifi":status["WirelessEnabled"],
        "state":status["State"],
        "type":status["PrimaryConnectionType"],
        "profiles":profiles
    }))
}
