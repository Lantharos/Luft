use gio::{
    BusType, DBusCallFlags, DBusConnection, DBusSignalFlags,
    glib::{self, Variant},
    prelude::*,
};
use serde::Deserialize;
use serde_json::{Value, json};

use super::value;
use crate::Sender;

const PROPERTIES: &str = "org.freedesktop.DBus.Properties";
const MANAGER: &str = "org.freedesktop.DBus.ObjectManager";
const ADAPTER: &str = "org.bluez.Adapter1";
const DEVICE: &str = "org.bluez.Device1";

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Section {
    Network,
    Display,
    Bluetooth,
    Extensions,
    Accounts,
    Power,
}

impl Section {
    fn topic(self) -> &'static str {
        match self {
            Self::Network => "settings.network",
            Self::Display => "settings.display",
            Self::Bluetooth => "settings.bluetooth",
            Self::Extensions => "settings.extensions",
            Self::Accounts => "settings.accounts",
            Self::Power => "settings.power",
        }
    }

    fn target(self) -> (BusType, &'static str, &'static str) {
        match self {
            Self::Display => (
                BusType::Session,
                "com.lantharos.Roof.Displays",
                "/com/lantharos/Roof/Displays",
            ),
            Self::Network => (
                BusType::System,
                "org.freedesktop.NetworkManager",
                "/org/freedesktop/NetworkManager",
            ),
            Self::Bluetooth => (BusType::System, "org.bluez", "/"),
            Self::Extensions => (
                BusType::Session,
                "com.lantharos.Roof.Extensions",
                "/com/lantharos/Roof/Extensions",
            ),
            Self::Accounts => (
                BusType::Session,
                "com.lantharos.Accounts1",
                "/com/lantharos/Accounts1",
            ),
            Self::Power => (
                BusType::System,
                "org.freedesktop.UPower.PowerProfiles",
                "/org/freedesktop/UPower/PowerProfiles",
            ),
        }
    }

    fn signals(self) -> &'static [(&'static str, &'static str)] {
        match self {
            Self::Bluetooth => &[
                (PROPERTIES, "PropertiesChanged"),
                (MANAGER, "InterfacesAdded"),
                (MANAGER, "InterfacesRemoved"),
            ],
            Self::Display => &[("com.lantharos.Roof.Displays", "Changed")],
            Self::Network => &[
                (PROPERTIES, "PropertiesChanged"),
                (
                    "org.freedesktop.NetworkManager.Settings.Connection",
                    "Updated",
                ),
            ],
            Self::Extensions => &[("com.lantharos.Roof.Extensions", "ExtensionsChanged")],
            Self::Accounts => &[("com.lantharos.Accounts1", "Changed")],
            _ => &[(PROPERTIES, "PropertiesChanged")],
        }
    }

    async fn read(self, connection: &DBusConnection) -> Option<Value> {
        let (_, name, path) = self.target();
        let (interface, method, args) = match self {
            Self::Display => (name, "State", None),
            Self::Network => return super::network::snapshot(connection, name, path).await,
            Self::Power => (PROPERTIES, "GetAll", Some((name,).to_variant())),
            Self::Bluetooth => (MANAGER, "GetManagedObjects", None),
            Self::Extensions => (name, "List", None),
            Self::Accounts => (name, "Accounts", None),
        };
        let result = connection
            .call_future(
                Some(name),
                path,
                interface,
                method,
                args.as_ref(),
                None,
                DBusCallFlags::NO_AUTO_START,
                5000,
            )
            .await
            .ok()?;
        if self == Self::Display {
            return Some(value::to_json(&result));
        }
        let result = result.child_value(0);
        if self == Self::Accounts {
            return serde_json::from_str(result.str()?).ok();
        }
        let data = value::to_json(&result);
        Some(match self {
            Self::Bluetooth => {
                let mut devices = Vec::new();
                let mut adapters = Vec::new();
                for (path, interfaces) in data.as_object()? {
                    if let Some(adapter) = interfaces.get(ADAPTER) {
                        adapters.push(json!({"path":path, "name":adapter["Alias"],"powered":adapter["Powered"]}));
                    }
                    if let Some(device) = interfaces.get(DEVICE)
                        && device["Paired"] == true
                    {
                        devices.push(json!({"path":path, "name":device["Alias"], "connected":device["Connected"]}));
                    }
                }
                json!({"adapters":adapters,"devices":devices})
            }
            Self::Power => json!({"profiles":data["Profiles"],"active":data["ActiveProfile"]}),
            Self::Extensions => data,
            Self::Accounts | Self::Network | Self::Display => unreachable!(),
        })
    }

    async fn watch(self, out: Sender, commands: async_channel::Receiver<Command>) {
        let (bus, name, path) = self.target();
        let Ok(connection) = gio::bus_get_future(bus).await else {
            out.send(self.topic(), &Value::Null);
            return;
        };
        let (dirty, changed) = async_channel::bounded(1);
        let _signals: Vec<_> = self
            .signals()
            .iter()
            .map(|(interface, signal)| {
                let dirty = dirty.clone();
                connection.subscribe_to_signal(
                    Some(name),
                    Some(interface),
                    Some(signal),
                    (!matches!(self, Self::Bluetooth | Self::Network)).then_some(path),
                    None,
                    DBusSignalFlags::NONE,
                    move |signal| {
                        if self == Self::Network
                            && signal.object_path != path
                            && signal.signal_name == "PropertiesChanged"
                        {
                            let interface = signal.parameters.child_value(0);
                            if !matches!(
                                interface.str(),
                                Some(
                                    "org.freedesktop.NetworkManager.Device"
                                        | "org.freedesktop.NetworkManager.Connection.Active"
                                )
                            ) {
                                return;
                            }
                        }
                        let _ = dirty.try_send(());
                    },
                )
            })
            .collect();
        let writer = connection.clone();
        let notify = out.clone();
        let updates = dirty.clone();
        let work = glib::spawn_future_local(async move {
            while let Ok(command) = commands.recv().await {
                let ok = command.run(self, &writer).await.is_some();
                notify.send("settings.error", &!ok);
                let _ = updates.try_send(());
            }
        });
        let _ = dirty.try_send(());
        while changed.recv().await.is_ok() {
            out.send(self.topic(), &self.read(&connection).await);
        }
        work.abort();
    }
}

type DisplayGroup = (i32, i32, f64, u32, Vec<(String, String)>);

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Command {
    Apply {
        serial: u32,
        groups: Vec<DisplayGroup>,
    },
    Activate {
        device: String,
        path: String,
    },
    Disconnect {
        device: String,
    },
    Wifi {
        on: bool,
    },
    Bluetooth {
        path: String,
        on: bool,
    },
    Connect {
        path: String,
        on: bool,
    },
    Extension {
        id: String,
        on: bool,
    },
    Rename {
        id: String,
        name: String,
    },
    Profile {
        profile: String,
    },
}

impl Command {
    async fn run(self, section: Section, connection: &DBusConnection) -> Option<()> {
        let (_, name, root) = section.target();
        let property = |path: String, interface: &str, key: &str, value: Variant| {
            (
                path,
                PROPERTIES,
                "Set",
                Some((interface, key, value).to_variant()),
            )
        };
        let (path, interface, method, params) = match (section, self) {
            (Section::Display, Self::Apply { serial, groups }) if !groups.is_empty() => (
                root.into(),
                name,
                "Apply",
                Some((serial, groups).to_variant()),
            ),
            (Section::Network, Self::Activate { device, path })
                if device.starts_with("/org/freedesktop/NetworkManager/Devices/")
                    && path.starts_with("/org/freedesktop/NetworkManager/Settings/") =>
            {
                let object = glib::variant::ObjectPath::try_from;
                (
                    root.into(),
                    name,
                    "ActivateConnection",
                    Some(
                        (
                            object(path).ok()?,
                            object(device).ok()?,
                            object("/".to_owned()).ok()?,
                        )
                            .to_variant(),
                    ),
                )
            }
            (Section::Network, Self::Disconnect { device })
                if device.starts_with("/org/freedesktop/NetworkManager/Devices/") =>
            {
                (
                    device,
                    "org.freedesktop.NetworkManager.Device",
                    "Disconnect",
                    None,
                )
            }
            (Section::Network, Self::Wifi { on }) => {
                property(root.into(), name, "WirelessEnabled", on.to_variant())
            }
            (Section::Power, Self::Profile { profile })
                if matches!(profile.as_str(), "balanced" | "performance" | "power-saver") =>
            {
                property(root.into(), name, "ActiveProfile", profile.to_variant())
            }
            (Section::Bluetooth, Self::Bluetooth { path, on })
                if path.starts_with("/org/bluez/hci") =>
            {
                property(path, ADAPTER, "Powered", on.to_variant())
            }
            (Section::Bluetooth, Self::Connect { path, on })
                if path.starts_with("/org/bluez/hci") =>
            {
                (
                    path,
                    DEVICE,
                    if on { "Connect" } else { "Disconnect" },
                    None,
                )
            }
            (Section::Extensions, Self::Extension { id, on }) => (
                root.into(),
                name,
                if on { "Enable" } else { "Disable" },
                Some((id,).to_variant()),
            ),
            (Section::Accounts, Self::Rename { id, name: label }) if !label.trim().is_empty() => (
                root.into(),
                name,
                "Rename",
                Some((id, label.trim()).to_variant()),
            ),
            _ => return None,
        };
        connection
            .call_future(
                Some(name),
                &path,
                interface,
                method,
                params.as_ref(),
                None,
                DBusCallFlags::NONE,
                20000,
            )
            .await
            .ok()?;
        Some(())
    }
}

pub(super) struct Services {
    out: Sender,
    task: Option<glib::JoinHandle<()>>,
    commands: Option<async_channel::Sender<Command>>,
}

impl Services {
    pub fn new(out: Sender) -> Self {
        Self {
            out,
            task: None,
            commands: None,
        }
    }

    pub fn watch(&mut self, json: &str) {
        if let Some(task) = self.task.take() {
            task.abort();
        }
        self.commands = None;
        if let Ok(section) = serde_json::from_str::<Section>(json) {
            let (commands, receiver) = async_channel::unbounded();
            self.commands = Some(commands);
            self.task = Some(glib::spawn_future_local(
                section.watch(self.out.clone(), receiver),
            ));
        }
    }

    pub fn command(&self, json: &str) {
        if super::system::preview() {
            return;
        }
        if let (Some(commands), Ok(command)) = (&self.commands, serde_json::from_str(json)) {
            let _ = commands.try_send(command);
        }
    }
}
