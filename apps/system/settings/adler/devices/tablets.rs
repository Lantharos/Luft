use crate::Sender;
use futures_util::StreamExt;
use gio::{Settings, glib, prelude::*};
use serde::Deserialize;
use serde_json::json;
use settings_lib::pen::{self, PenKind};
use std::{cell::RefCell, collections::BTreeMap, rc::Rc};

type Entries = BTreeMap<String, (String, Settings)>;

pub struct Tablets {
    entries: Rc<RefCell<Entries>>,
    devices: tokio::task::JoinHandle<()>,
    updates: glib::JoinHandle<()>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", tag = "action", content = "value")]
enum Edit {
    Proportions(bool),
    Output([String; 3]),
}

#[derive(Deserialize)]
struct Change {
    id: String,
    #[serde(flatten)]
    edit: Edit,
}

impl Tablets {
    pub fn watch(out: Sender) -> Self {
        let (publish, changes) = async_channel::bounded(1);
        let devices = luft_dbus::runtime::spawn(async move {
            let Ok(mut events) = pen::changes().await else {
                return;
            };
            loop {
                let list = pen::read().await.unwrap_or_default();
                if publish.send(list).await.is_err() || events.next().await.is_none() {
                    break;
                }
            }
        });
        let entries = Rc::new(RefCell::new(Entries::new()));
        let items = entries.clone();
        let updates = glib::spawn_future_local(async move {
            while let Ok(list) = changes.recv().await {
                let mut active = items.borrow_mut();
                active.clear();
                for pen in list {
                    if pen.kind != PenKind::Tablet || pen.id.is_empty() || pen.id.contains('/') {
                        continue;
                    }
                    let path = format!("/org/gnome/desktop/peripherals/tablets/{}/", pen.id);
                    let settings =
                        Settings::with_path("org.gnome.desktop.peripherals.tablet", &path);
                    let weak = Rc::downgrade(&items);
                    let sender = out.clone();
                    settings.connect_changed(None, move |_, key| {
                        if matches!(key, "output" | "keep-aspect")
                            && let Some(entries) = weak.upgrade()
                        {
                            send(&sender, &entries.borrow());
                        }
                    });
                    active.insert(pen.id, (pen.name, settings));
                }
                send(&out, &active);
            }
        });
        Self {
            entries,
            devices,
            updates,
        }
    }

    pub fn apply(&self, json: &str) -> Option<()> {
        let Change { id, edit } = serde_json::from_str(json).ok()?;
        let items = self.entries.borrow();
        let (_, settings) = items.get(&id)?;
        match edit {
            Edit::Output(output) => settings.set("output", output.to_vec()),
            Edit::Proportions(on) => settings.set_boolean("keep-aspect", on),
        }
        .ok()
    }
}

fn send(out: &Sender, entries: &Entries) {
    let items: Vec<_> = entries
        .iter()
        .map(|(id, (name, settings))| {
            json!({
                "id": id, "name": name,
                "output": settings.get::<Vec<String>>("output"),
                "proportions": settings.boolean("keep-aspect"),
            })
        })
        .collect();
    out.send("settings.tablets", &items);
}

impl Drop for Tablets {
    fn drop(&mut self) {
        self.devices.abort();
        self.updates.abort();
    }
}
