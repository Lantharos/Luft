use crate::Sender;
use luft_dbus::{failed, runtime};
use luft_identity::permissions::{self, BACKGROUND_CLIPBOARD, StoreProxy, YES};
use luft_identity::permissions::{DOWNLOADS, FULL_ACCESS, MICROPHONE, NETWORK, NO};
use luft_software::apps::appimage;
use serde::Deserialize;

use std::collections::BTreeMap;

const GRANTS: [(&str, &str, &str); 3] = [
    ("location", "location", "location"),
    ("camera", "devices", "camera"),
    (
        "clipboard",
        BACKGROUND_CLIPBOARD.table,
        BACKGROUND_CLIPBOARD.id,
    ),
];

type Grants = BTreeMap<String, BTreeMap<&'static str, bool>>;

async fn fetch() -> Result<Grants, String> {
    let bus = luft_dbus::session().await?;
    let mut grants = Grants::new();
    for (key, table, id) in GRANTS {
        let apps = permissions::lookup(bus, table, id).await.map_err(failed)?;
        for (app, values) in apps {
            if app.is_empty() {
                continue;
            }
            if let Some(value) = values.first() {
                grants.entry(app).or_default().insert(
                    key,
                    if key == "location" {
                        value != "NONE"
                    } else {
                        value == YES
                    },
                );
            }
        }
    }
    let installed = runtime::handle()
        .spawn_blocking(appimage::list)
        .await
        .map_err(failed)?;
    if !installed.is_empty() {
        let full = permissions::lookup(bus, FULL_ACCESS.table, FULL_ACCESS.id)
            .await
            .map_err(failed)?;
        let sandboxed = installed
            .iter()
            .filter(|item| {
                !full
                    .get(&item.id)
                    .is_some_and(|answers| answers.first().is_some_and(|value| value == YES))
            })
            .collect::<Vec<_>>();
        for (key, permission, default) in [
            ("internet", NETWORK, true),
            ("downloads", DOWNLOADS, true),
            ("microphone", MICROPHONE, false),
        ] {
            let table = permissions::lookup(bus, permission.table, permission.id)
                .await
                .map_err(failed)?;
            for item in &sandboxed {
                let values = grants.entry(item.id.clone()).or_default();
                let value = table.get(&item.id).and_then(|answers| answers.first());
                values.insert(
                    key,
                    if default {
                        value.is_none_or(|answer| answer != NO)
                    } else {
                        value.is_some_and(|answer| answer == YES)
                    },
                );
                values.entry("camera").or_insert(false);
            }
        }
    }
    Ok(grants)
}

#[derive(Deserialize)]
struct Change {
    app: String,
    key: String,
    allowed: bool,
}

async fn set(change: Change) -> Result<(), String> {
    let bus = luft_dbus::session().await?;
    let Change { app, key, allowed } = change;
    if matches!(
        key.as_str(),
        "camera" | "internet" | "downloads" | "microphone"
    ) && !app.contains(['/', '\0'])
        && appimage::find(&app).is_ok()
    {
        return match key.as_str() {
            "internet" => {
                permissions::set_values(bus, &NETWORK, &app, if allowed { &[] } else { &[NO] })
                    .await
                    .map_err(failed)
            }
            "downloads" => appimage::set_switch(&app, appimage::Switch::Downloads, allowed).await,
            "microphone" => appimage::set_switch(&app, appimage::Switch::Microphone, allowed).await,
            _ => appimage::set_switch(&app, appimage::Switch::Camera, allowed).await,
        };
    }
    let (_, table, id) = GRANTS
        .into_iter()
        .find(|(kind, _, _)| *kind == key)
        .ok_or_else(String::new)?;
    let previous = permissions::lookup(bus, table, id)
        .await
        .map_err(failed)?
        .remove(&app)
        .ok_or_else(String::new)?;
    if key == "location" {
        let used = previous.get(1).map_or("0", String::as_str);
        let level = if allowed { "EXACT" } else { "NONE" };
        StoreProxy::new(bus)
            .await
            .map_err(failed)?
            .set_permission(table, true, id, &app, &[level, used])
            .await
            .map_err(failed)
    } else {
        permissions::set(bus, table, id, &app, allowed)
            .await
            .map_err(failed)
    }
}
pub fn watch(out: &Sender) -> Option<gio::SignalSubscription> {
    const STORE: &str = "org.freedesktop.impl.portal.PermissionStore";
    let bus = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE).ok();
    let subscription = bus.map(|bus| {
        let out = out.clone();
        bus.subscribe_to_signal(
            Some(STORE),
            Some(STORE),
            Some("Changed"),
            Some("/org/freedesktop/impl/portal/PermissionStore"),
            None,
            gio::DBusSignalFlags::NONE,
            move |signal| {
                let table = signal.parameters.child_value(0);
                if table.str() == Some(NETWORK.table)
                    || table.str() == Some(FULL_ACCESS.table)
                    || GRANTS.iter().any(|(_, name, _)| table.str() == Some(*name))
                {
                    load(out.clone());
                }
            },
        )
    });
    load(out.clone());
    subscription
}

fn load(out: Sender) {
    runtime::spawn(async move {
        out.send("settings.grants", &fetch().await.ok());
    });
}
pub fn change(out: Sender, json: &str) {
    if !super::system::preview()
        && let Ok(change) = serde_json::from_str(json)
    {
        runtime::spawn(async move {
            out.send("settings.error", &set(change).await.is_err());
        });
    }
}
