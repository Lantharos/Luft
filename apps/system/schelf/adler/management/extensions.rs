use crate::Sender;
use gio::{
    BusType, DBusCallFlags, DBusConnection, DBusSignalFlags,
    glib::{self, Variant, VariantDict},
    prelude::*,
};
use serde_json::{Value, json};

const ROOF: &str = "com.lantharos.Roof.Extensions";
const PATH: &str = "/com/lantharos/Roof/Extensions";

async fn request(
    bus: &DBusConnection,
    method: &str,
    args: Option<&Variant>,
) -> Result<Variant, glib::Error> {
    bus.call_future(
        Some(ROOF),
        PATH,
        ROOF,
        method,
        args,
        None,
        DBusCallFlags::NO_AUTO_START,
        10000,
    )
    .await
}

fn extension(entry: Variant) -> Option<Value> {
    let fields = VariantDict::new(Some(&entry));
    let id = fields.lookup::<String>("id").ok()??;
    let name = fields.lookup::<String>("name").ok()??;
    let state = fields.lookup::<String>("state").ok()??;
    let enabled = fields.lookup::<bool>("enabled").ok()??;
    let problem = fields.lookup::<String>("problem").ok().flatten();
    Some(json!({
        "id": id, "name": name, "state": state, "enabled": enabled, "problem": problem,
    }))
}

async fn read(bus: &DBusConnection, out: &Sender) {
    let result = request(bus, "List", None).await.map(|reply| {
        reply
            .child_value(0)
            .iter()
            .filter_map(extension)
            .collect::<Vec<_>>()
    });
    out.send(
        "schelf.extensions",
        &super::result(result.map_err(|e| e.to_string())),
    );
}

async fn watch(out: Sender, rx: async_channel::Receiver<Value>, tx: async_channel::Sender<Value>) {
    let bus = match gio::bus_get_future(BusType::Session).await {
        Ok(bus) => bus,
        Err(error) => {
            out.send("schelf.extensions", &json!({"error":error.to_string()}));
            return;
        }
    };
    let _watch = bus.subscribe_to_signal(
        Some(ROOF),
        Some(ROOF),
        Some("ExtensionsChanged"),
        Some(PATH),
        None,
        DBusSignalFlags::NONE,
        move |_| {
            let _ = tx.try_send(Value::Null);
        },
    );
    read(&bus, &out).await;
    while let Ok(change) = rx.recv().await {
        if let Some(id) = change["id"].as_str() {
            let method = if change["on"] == true {
                "Enable"
            } else {
                "Disable"
            };
            let error = request(&bus, method, Some(&(id,).to_variant()))
                .await
                .err()
                .map(|e| e.to_string());
            out.send("schelf.extension-result", &json!({"id":id,"error":error}));
        }
        read(&bus, &out).await;
    }
}

pub fn start(out: Sender) -> impl FnMut(Value) {
    let mut worker: Option<glib::JoinHandle<()>> = None;
    let mut commands: Option<async_channel::Sender<Value>> = None;
    move |value| {
        if let Some(enabled) = value.as_bool() {
            if let Some(task) = worker.take() {
                task.abort();
            }
            commands = None;
            if enabled {
                let (tx, rx) = async_channel::unbounded();
                worker = Some(glib::spawn_future_local(watch(out.clone(), rx, tx.clone())));
                commands = Some(tx);
            }
        } else if let Some(sender) = &commands {
            let _ = sender.try_send(value);
        }
    }
}
