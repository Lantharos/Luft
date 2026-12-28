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

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Section {
    Display,
    Extensions,
    Power,
}

impl Section {
    fn topic(self) -> &'static str {
        match self {
            Self::Display => "settings.display",
            Self::Extensions => "settings.extensions",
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
            Self::Extensions => (
                BusType::Session,
                "com.lantharos.Roof.Extensions",
                "/com/lantharos/Roof/Extensions",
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
            Self::Display => &[("com.lantharos.Roof.Displays", "Changed")],
            Self::Extensions => &[("com.lantharos.Roof.Extensions", "ExtensionsChanged")],
            _ => &[(PROPERTIES, "PropertiesChanged")],
        }
    }

    async fn read(self, connection: &DBusConnection) -> Option<Value> {
        let (_, name, path) = self.target();
        let (interface, method, args) = match self {
            Self::Display => (name, "State", None),
            Self::Power => (PROPERTIES, "GetAll", Some((name,).to_variant())),
            Self::Extensions => (name, "List", None),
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
        let data = value::to_json(&result);
        Some(match self {
            Self::Power => json!({"profiles":data["Profiles"],"active":data["ActiveProfile"]}),
            Self::Extensions => data,
            Self::Display => unreachable!(),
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
                    Some(path),
                    None,
                    DBusSignalFlags::NONE,
                    move |_| {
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
    Extension {
        id: String,
        on: bool,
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
            (Section::Power, Self::Profile { profile })
                if matches!(profile.as_str(), "balanced" | "performance" | "power-saver") =>
            {
                property(root.into(), name, "ActiveProfile", profile.to_variant())
            }
            (Section::Extensions, Self::Extension { id, on }) => (
                root.into(),
                name,
                if on { "Enable" } else { "Disable" },
                Some((id,).to_variant()),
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
