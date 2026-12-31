use gio::{BusType, DBusCallFlags, DBusConnection, DBusSignalFlags, glib, prelude::*};
use serde::Deserialize;
use serde_json::Value;

use super::value;
use crate::Sender;

const NAME: &str = "com.lantharos.Roof.Displays";
const PATH: &str = "/com/lantharos/Roof/Displays";

async fn read(connection: &DBusConnection) -> Option<Value> {
    let result = connection
        .call_future(
            Some(NAME),
            PATH,
            NAME,
            "State",
            None,
            None,
            DBusCallFlags::NO_AUTO_START,
            5000,
        )
        .await
        .ok()?;
    Some(value::to_json(&result))
}

async fn watch(out: Sender, commands: async_channel::Receiver<Layout>) {
    let Ok(connection) = gio::bus_get_future(BusType::Session).await else {
        out.send("settings.display", &Value::Null);
        return;
    };
    let (dirty, changed) = async_channel::bounded(1);
    let _signal = connection.subscribe_to_signal(
        Some(NAME),
        Some(NAME),
        Some("Changed"),
        Some(PATH),
        None,
        DBusSignalFlags::NONE,
        move |_| {
            let _ = dirty.try_send(());
        },
    );
    out.send("settings.displays.applying", &false);
    loop {
        out.send("settings.display", &read(&connection).await);
        loop {
            let layout = tokio::select! {
                _ = changed.recv() => break,
                command = commands.recv() => match command {
                    Ok(layout) => layout,
                    Err(_) => return,
                },
            };
            out.send("settings.displays.applying", &true);
            let applied = layout.apply(&connection).await;
            out.send("settings.displays.applying", &false);
            out.send("settings.error", &!applied);
            if applied {
                break;
            }
        }
    }
}

type DisplayGroup = (i32, i32, f64, u32, Vec<(String, String)>);

#[derive(Deserialize)]
struct Layout {
    serial: u32,
    groups: Vec<DisplayGroup>,
}

impl Layout {
    async fn apply(self, connection: &DBusConnection) -> bool {
        !self.groups.is_empty()
            && connection
                .call_future(
                    Some(NAME),
                    PATH,
                    NAME,
                    "Apply",
                    Some(&(self.serial, self.groups).to_variant()),
                    None,
                    DBusCallFlags::NONE,
                    20000,
                )
                .await
                .is_ok()
    }
}

pub(super) struct Displays {
    out: Sender,
    task: Option<glib::JoinHandle<()>>,
    commands: Option<async_channel::Sender<Layout>>,
}

impl Displays {
    pub fn new(out: Sender) -> Self {
        Self {
            out,
            task: None,
            commands: None,
        }
    }

    pub fn watch(&mut self, active: bool) {
        if let Some(task) = self.task.take() {
            task.abort();
        }
        self.commands = None;
        if active {
            let (commands, receiver) = async_channel::unbounded();
            self.commands = Some(commands);
            self.task = Some(glib::spawn_future_local(watch(self.out.clone(), receiver)));
        }
    }

    pub fn apply(&self, json: &str) {
        if super::system::preview() {
            return;
        }
        if let (Some(commands), Ok(command)) = (&self.commands, serde_json::from_str(json)) {
            let _ = commands.try_send(command);
        }
    }
}
