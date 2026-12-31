use crate::Sender;
use gio::prelude::*;
use luft_app::{
    apps,
    portal::{self, FileChooser, Filter},
};
use luft_dbus::{objects::settle, runtime};
use luft_software::apps::places::{self, Access, DriveTarget};
use luft_software::http::missing;
use schelf_core::library::{InstalledApp, Source};
use serde_json::{Value, json};

/// Says each time the drives plugged in may have changed, until it's dropped.
pub struct Drives(tokio::task::JoinHandle<()>);

impl Drop for Drives {
    fn drop(&mut self) {
        self.0.abort();
    }
}

pub fn watch(out: Sender) -> Drives {
    Drives(runtime::spawn(async move {
        let mut changes = match places::changes().await {
            Ok(changes) => changes,
            Err(error) => return eprintln!("Schelf can't follow drives: {error}"),
        };
        while settle(&mut changes).await {
            out.send("schelf.drives", &[true]);
        }
    }))
}

async fn customize(desktop: &str, arg: &Value) -> Result<Value, String> {
    let own = gio_unix::DesktopAppInfo::new(desktop)
        .ok_or_else(missing)?
        .name()
        .to_string();
    match arg["action"].as_str() {
        Some("rename") => apps::set_custom_name(desktop, arg["name"].as_str().ok_or_else(missing)?)
            .map_err(|error| error.to_string())?,
        Some("reset") => apps::reset_custom_icons(desktop).map_err(|error| error.to_string())?,
        Some(action @ ("icon" | "symbolic")) => {
            let symbolic = action == "symbolic";
            let picker = FileChooser {
                title: arg["title"].as_str().ok_or_else(missing)?,
                filters: vec![Filter {
                    name: if symbolic { "SVG" } else { "PNG, SVG" },
                    patterns: if symbolic {
                        vec!["*.svg".to_string()]
                    } else {
                        vec!["*.svg".to_string(), "*.png".to_string()]
                    },
                }],
                ..Default::default()
            };
            if let Some(path) = picker
                .open()
                .await?
                .first()
                .and_then(|uri| portal::uri_path(uri))
            {
                if symbolic {
                    apps::set_custom_symbolic(desktop, &path)
                } else {
                    apps::set_custom_icon(desktop, &path)
                }
                .map_err(|error| error.to_string())?;
            }
        }
        _ => (),
    }
    Ok(
        json!({"own":own,"custom":apps::custom_name(desktop),"icon":apps::custom_icon(desktop).is_some(),"symbolic":apps::custom_symbolic(desktop)}),
    )
}

async fn locations(app: &InstalledApp, arg: &Value) -> Result<Value, String> {
    let id = app.id.as_str();
    let session = luft_dbus::session().await?;
    let restart = match arg["action"].as_str() {
        Some(action @ ("give" | "take")) => {
            let drive = DriveTarget {
                app: id.into(),
                uuid: arg["uuid"].as_str().ok_or_else(missing)?.into(),
                drive: arg["drive"].as_str().ok_or_else(missing)?.into(),
                read_only: arg["readOnly"].as_bool().unwrap_or(true),
            };
            if action == "give" {
                places::give_chosen(session, drive).await?;
            } else {
                places::take_chosen(session, drive).await?;
            }
            Some(super::preferences::needs_restart(app)?)
        }
        Some("remove") => {
            places::take_folder(session, id, arg["path"].as_str().ok_or_else(missing)?).await?;
            Some(super::preferences::needs_restart(app)?)
        }
        Some("pick") => {
            let chooser = FileChooser {
                title: arg["title"].as_str().ok_or_else(missing)?,
                ..Default::default()
            };
            if let Some(uri) = chooser.open_folder().await? {
                let path = portal::uri_path(&uri).ok_or_else(missing)?;
                places::give_folder(
                    session,
                    id,
                    path.to_str().ok_or_else(missing)?,
                    Access::ReadWrite,
                )
                .await?;
                Some(super::preferences::needs_restart(app)?)
            } else {
                None
            }
        }
        Some("restart") => {
            super::preferences::restart(app, arg["token"].as_str())?;
            Some(false)
        }
        _ => None,
    };
    let drives = places::given(session).await?.remove(id).unwrap_or_default();
    let folders = places::folders(session, id)
        .await?
        .into_iter()
        .map(|(path, access)| json!({"path":path,"readOnly":access==Access::ReadOnly}))
        .collect::<Vec<_>>();
    let available = super::result(places::plugged(session, id).await);
    Ok(json!({"drives":drives,"folders":folders,"available":available,"restart":restart}))
}
fn services(apps: &mut [InstalledApp], key: &str, inputs: &Value) -> Result<Value, String> {
    let app = apps
        .iter_mut()
        .find(|app| app.key == key && app.source == Source::System)
        .ok_or_else(missing)?;
    if let Some(unit) = inputs["unit"].as_str() {
        let service = app
            .services
            .iter_mut()
            .find(|service| service.unit == unit)
            .ok_or_else(missing)?;
        let on = inputs["on"].as_bool().ok_or_else(missing)?;
        luft_dbus::runtime::block_on(luft_software::system::system_packages::set_service(
            unit, on,
        ))?;
        service.on = on;
    }
    Ok(json!({"services":app.services}))
}
pub fn request(apps: &mut [InstalledApp], arg: &Value, preview: bool) -> Value {
    let key = arg["key"].as_str().unwrap_or_default();
    let inputs = if preview { &Value::Null } else { arg };
    let response = if let Some(installed) = key.strip_prefix("services/") {
        services(apps, installed, inputs)
    } else if let Some(desktop) = key.strip_prefix("launcher/") {
        luft_dbus::runtime::block_on(customize(desktop, inputs))
    } else if let Some(app) = apps
        .iter()
        .find(|app| app.key == key && matches!(app.source, Source::Flatpak | Source::AppImage))
    {
        luft_dbus::runtime::block_on(locations(app, inputs))
    } else {
        Err(missing())
    };
    let mut reply = super::result(response);
    reply["key"] = json!(key);
    reply
}
