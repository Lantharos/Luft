use adler::{Type, blocking, command};
use gio::SettingsSchemaSource;
use gio::glib::BoolError;
use gio::prelude::*;
use luft_app::apps::notifications;
use luft_software::http::missing;
use serde::{Deserialize, Serialize};

use super::super::preview;

const ALERTS: &str = "org.gnome.desktop.notifications";
const OPTIONS: &str = "org.gnome.desktop.notifications.application";
const RULES: &str = "com.lantharos.luft.notifications.application";
const CHILDREN: &str = "application-children";

/// What a notification of an app sounds like.
#[derive(Serialize, Deserialize, Type, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Sound {
    Automatic,
    Luft,
    App,
    None,
}

/// Which notifications of an app come through while Do Not Disturb is on.
#[derive(Serialize, Deserialize, Type, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Interruptions {
    Never,
    Urgent,
    Always,
}

/// How an app may notify.
#[derive(Serialize, Deserialize, Type, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Alerts {
    allow: bool,
    banners: bool,
    lock_screen: bool,
    lock_screen_content: bool,
    /// Whether the lock screen shows any app's notifications.
    lock_enabled: bool,
    /// Whether they stay in the list.
    keep: bool,
    sound: Sound,
    dnd: Interruptions,
}

/// The settings the notifications of one app are in.
struct Kept {
    child: String,
    global: gio::Settings,
    options: gio::Settings,
    rules: gio::Settings,
}

impl Kept {
    fn of(desktop: &str) -> Result<Self, String> {
        let schemas = SettingsSchemaSource::default().ok_or_else(missing)?;
        let known = [ALERTS, OPTIONS, RULES]
            .iter()
            .all(|schema| schemas.lookup(schema, true).is_some());
        let installed = || {
            let apps = gio::AppInfo::all();
            apps.iter().any(|app| app.id().as_deref() == Some(desktop))
        };
        if !known || !installed() {
            return Err(missing());
        }
        let child = notifications::child_of(desktop);
        let path = format!("/org/gnome/desktop/notifications/application/{child}/");
        Ok(Self {
            global: gio::Settings::new(ALERTS),
            options: gio::Settings::with_path(OPTIONS, &path),
            rules: notifications::rules_for(&child),
            child,
        })
    }

    fn read(&self) -> Alerts {
        let Self {
            global,
            options,
            rules,
            ..
        } = self;
        Alerts {
            allow: options.boolean("enable"),
            banners: options.boolean("show-banners"),
            lock_screen: options.boolean("show-in-lock-screen"),
            lock_screen_content: options.boolean("details-in-lock-screen"),
            lock_enabled: global.boolean("show-in-lock-screen"),
            keep: rules.boolean("keep-in-list"),
            sound: match rules.string("sound").as_str() {
                "luft" => Sound::Luft,
                "app" => Sound::App,
                "none" => Sound::None,
                _ => Sound::Automatic,
            },
            dnd: match rules.string("during-do-not-disturb").as_str() {
                "never" => Interruptions::Never,
                "always" => Interruptions::Always,
                _ => Interruptions::Urgent,
            },
        }
    }

    /// Writes what differs, and makes the app known to the settings.
    fn write(&self, desktop: &str, wanted: &Alerts) -> Result<(), BoolError> {
        let Self {
            child,
            global,
            options,
            rules,
        } = self;
        options.set_string("application-id", desktop)?;
        let mut children: Vec<String> = global
            .strv(CHILDREN)
            .iter()
            .map(ToString::to_string)
            .collect();
        if !children.contains(child) {
            children.push(child.clone());
            global.set_strv(CHILDREN, children)?;
        }
        let current = self.read();
        let switches = [
            (options, "enable", current.allow, wanted.allow),
            (options, "show-banners", current.banners, wanted.banners),
            (
                options,
                "show-in-lock-screen",
                current.lock_screen,
                wanted.lock_screen,
            ),
            (
                options,
                "details-in-lock-screen",
                current.lock_screen_content,
                wanted.lock_screen_content,
            ),
            (rules, "keep-in-list", current.keep, wanted.keep),
        ];
        for (settings, key, before, now) in switches {
            if before != now {
                settings.set_boolean(key, now)?;
            }
        }
        if current.sound != wanted.sound {
            let sound = match wanted.sound {
                Sound::Automatic => "automatic",
                Sound::Luft => "luft",
                Sound::App => "app",
                Sound::None => "none",
            };
            rules.set_string("sound", sound)?;
        }
        if current.dnd != wanted.dnd {
            let interruptions = match wanted.dnd {
                Interruptions::Never => "never",
                Interruptions::Urgent => "urgent",
                Interruptions::Always => "always",
            };
            rules.set_string("during-do-not-disturb", interruptions)?;
        }
        Ok(())
    }
}

/// How the app with this menu entry may notify.
#[command]
pub async fn alerts(desktop: String) -> Result<Alerts, String> {
    blocking(move || Ok(Kept::of(&desktop)?.read())).await
}

#[command]
pub async fn set_alerts(desktop: String, alerts: Alerts) -> Result<Alerts, String> {
    preview::refuse()?;
    blocking(move || {
        let kept = Kept::of(&desktop)?;
        kept.write(&desktop, &alerts)
            .map_err(|error| error.to_string())?;
        Ok(kept.read())
    })
    .await
}
