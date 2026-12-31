use luft_dbus::runtime::block_on;
use luft_software::apps::{appimage, flatpak};
use schelf_core::library::{InstalledApp, Source, full_access};
use serde_json::{Value, json};

/// Why an AppImage says it needs full access.
fn reason(app: &InstalledApp) -> Option<String> {
    if app.source != Source::AppImage {
        return None;
    }
    let file = appimage::find(&app.id).ok()?;
    appimage::inspect(&file.path).ok()?.declaration?.unsandboxed
}

fn read(app: &InstalledApp) -> Result<Value, String> {
    let missing = luft_software::http::missing;
    let permissions = match app.source {
        Source::AppImage => block_on(appimage::granted(&app.id))?,
        Source::Flatpak => flatpak::permissions(
            app.installation.ok_or_else(missing)?,
            app.reference.as_deref().ok_or_else(missing)?,
        )?,
        _ => return Err(missing()),
    };
    let full = block_on(flatpak::has_full_access(&app.id));
    Ok(json!({"fullAccess":full,"access":permissions,"reason":reason(app)}))
}

pub(super) fn needs_restart(app: &InstalledApp) -> Result<bool, String> {
    Ok(app.desktop.is_some() && schelf_lib::native::running(&app.id)?)
}

pub(super) fn restart(app: &InstalledApp, token: Option<&str>) -> Result<(), String> {
    if !matches!(app.source, Source::AppImage | Source::Flatpak) {
        return Err(luft_software::http::missing());
    }
    let desktop = app
        .desktop
        .as_deref()
        .ok_or_else(luft_software::http::missing)?;
    schelf_lib::native::restart(&app.id, desktop, token)
}

fn change(app: &InstalledApp, setting: &str, on: bool) -> Result<(), String> {
    if setting == "fullAccess" {
        return block_on(full_access::change(full_access::Change {
            id: app.id.clone(),
            source: app.source,
            on,
        }));
    }
    if app.source != Source::AppImage {
        return Err(luft_software::http::missing());
    }
    let switch = match setting {
        "downloads" => appimage::Switch::Downloads,
        "camera" => appimage::Switch::Camera,
        "microphone" => appimage::Switch::Microphone,
        "x11" => appimage::Switch::X11,
        _ => return Err(luft_software::http::missing()),
    };
    block_on(appimage::set_switch(&app.id, switch, on))
}

fn desktop_settings(desktop: &str, request: &Value, preview: bool) -> Result<Value, String> {
    use gio::prelude::*;
    use luft_software::http::missing;
    gio_unix::DesktopAppInfo::new(desktop).ok_or_else(missing)?;
    let schema = gio::SettingsSchemaSource::default()
        .and_then(|source| source.lookup("com.lantharos.luft", true))
        .ok_or_else(missing)?;
    let settings = gio::Settings::new_full(&schema, None::<&gio::SettingsBackend>, None);
    let mut state = json!({});
    for (field, key) in [
        ("pinned", "favorite-apps"),
        ("floating", "floating-apps"),
        ("transparent", "see-through-apps"),
    ] {
        let list = settings.strv(key);
        let mut enabled = list.iter().any(|item| item == desktop);
        if !preview && request["setting"] == field {
            let on = request["on"].as_bool().ok_or_else(missing)?;
            if on != enabled {
                let mut apps: Vec<_> = list
                    .iter()
                    .map(|item| item.as_str())
                    .filter(|id| *id != desktop)
                    .collect();
                if on {
                    apps.push(desktop);
                }
                settings
                    .set_strv(key, apps)
                    .map_err(|error| error.to_string())?;
                enabled = on;
            }
        }
        state[field] = json!(enabled);
    }
    Ok(state)
}

pub fn handle(
    apps: &[InstalledApp],
    request: &Value,
    preview: bool,
    policy: &luft_policy::Policy,
) -> Value {
    let key = &request["key"];
    let response = if let Some(desktop) = key.as_str().and_then(|id| id.strip_prefix("notify/")) {
        alert_settings(desktop, request, preview)
    } else if let Some(desktop) = key.as_str().and_then(|id| id.strip_prefix("desktop/")) {
        if super::policy::desktop_allowed(policy) {
            desktop_settings(desktop, request, preview)
        } else {
            Err(luft_software::http::missing())
        }
    } else {
        apps.iter()
            .find(|item| key == &item.key)
            .ok_or_else(luft_software::http::missing)
            .and_then(|app| {
                if !preview
                    && let (Some(setting), Some(on)) =
                        (request["setting"].as_str(), request["on"].as_bool())
                {
                    if setting == "restart" {
                        restart(app, request["token"].as_str())?;
                    } else {
                        change(app, setting, on)?;
                        let mut state = read(app)?;
                        state["restart"] = json!(needs_restart(app)?);
                        return Ok(state);
                    }
                }
                read(app)
            })
    };
    let mut reply = super::result(response);
    reply["key"] = key.clone();
    reply
}

use luft_app::apps::notifications;

const ALERTS: &str = "org.gnome.desktop.notifications";
const OPTIONS: &str = "org.gnome.desktop.notifications.application";
const RULES: &str = "com.lantharos.luft.notifications.application";

fn alert_settings(desktop: &str, request: &Value, preview: bool) -> Result<Value, String> {
    use gio::prelude::*;
    use luft_software::http::missing;
    let schemas = gio::SettingsSchemaSource::default().ok_or_else(missing)?;
    if ![ALERTS, OPTIONS, RULES]
        .iter()
        .all(|id| schemas.lookup(id, true).is_some())
        || !gio::AppInfo::all()
            .iter()
            .any(|app| app.id().as_deref() == Some(desktop))
    {
        return Err(missing());
    }
    let child = notifications::child_of(desktop);
    let options = gio::Settings::with_path(
        OPTIONS,
        &format!("/org/gnome/desktop/notifications/application/{child}/"),
    );
    let rules = notifications::rules_for(&child);
    let global = gio::Settings::new(ALERTS);
    if !preview && let Some(setting) = request["setting"].as_str() {
        let value = &request["on"];
        let boolean = || value.as_bool().ok_or_else(missing);
        let failed = |error: gio::glib::BoolError| error.to_string();
        options
            .set_string("application-id", desktop)
            .map_err(failed)?;
        let mut names: Vec<String> = global
            .strv("application-children")
            .iter()
            .map(ToString::to_string)
            .collect();
        if !names.contains(&child) {
            names.push(child);
            global
                .set_strv("application-children", names)
                .map_err(failed)?;
        }
        match setting {
            "allow" => options.set_boolean("enable", boolean()?),
            "banners" => options.set_boolean("show-banners", boolean()?),
            "lock-screen" => options.set_boolean("show-in-lock-screen", boolean()?),
            "lock-screen-content" => options.set_boolean("details-in-lock-screen", boolean()?),
            "keep" => rules.set_boolean("keep-in-list", boolean()?),
            "sound" => rules.set_string("sound", value.as_str().ok_or_else(missing)?),
            "dnd" => rules.set_string("during-do-not-disturb", value.as_str().ok_or_else(missing)?),
            _ => return Err(missing()),
        }
        .map_err(failed)?;
    }
    Ok(json!({
         "allow":options.boolean("enable"),
         "banners":options.boolean("show-banners"),
         "lock-screen":options.boolean("show-in-lock-screen"),
         "lock-screen-content":options.boolean("details-in-lock-screen"),
         "lockEnabled":global.boolean("show-in-lock-screen"),
         "keep":rules.boolean("keep-in-list"),
         "sound":rules.string("sound").as_str(),
         "dnd":rules.string("during-do-not-disturb").as_str(),
    }))
}
