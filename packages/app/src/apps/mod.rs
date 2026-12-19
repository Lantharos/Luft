mod custom_icons;
mod custom_names;
mod icons;
pub mod notifications;

pub use custom_icons::{
    custom_icon, has_custom_symbolic, reset_custom_icons, set_custom_icon, set_custom_symbolic,
};
pub use custom_names::{custom_name, set_custom_name};

use gio::prelude::*;
use serde::Serialize;
use specta::Type;

#[derive(Serialize, Clone, Type)]
pub struct App {
    pub id: String,
    pub name: String,
    pub icon: Option<String>,
}

impl App {
    pub fn new(id: String, info: &impl IsA<gio::AppInfo>) -> Self {
        let icon = custom_icon(&id)
            .map(|path| path.to_string_lossy().into_owned())
            .or_else(|| info.icon().and_then(|icon| icon_path(&icon)));
        let name = custom_name(&id).unwrap_or_else(|| info.name().to_string());
        Self { id, name, icon }
    }

    pub fn from_info(info: &impl IsA<gio::AppInfo>) -> Option<Self> {
        Some(Self::new(info.id()?.to_string(), info))
    }

    pub fn by_id(id: &str) -> Option<Self> {
        Self::from_info(&gio_unix::DesktopAppInfo::new(id)?)
    }

    /// The app a program belongs to, by the program's name: a Luft app's, such as `flatbed`, or one an app starts
    /// directly. Interpreters and launchers run all kinds of things, so they never name an app.
    pub fn by_program(program: &str) -> Option<Self> {
        if LAUNCHERS.contains(&program) {
            return None;
        }
        let luft = format!("com.lantharos.{program}.desktop");
        gio::AppInfo::all()
            .into_iter()
            .find(|info| {
                info.id().is_some_and(|id| id.eq_ignore_ascii_case(&luft))
                    || info.commandline().is_some()
                        && info
                            .executable()
                            .as_deref()
                            .and_then(|path| path.file_name())
                            .is_some_and(|name| name == program)
            })
            .and_then(|info| Self::from_info(&info))
    }
}

const LAUNCHERS: [&str; 12] = [
    "bash", "bun", "env", "flatpak", "java", "node", "perl", "python", "python3", "ruby", "sh",
    "wine",
];

pub fn icon_path(icon: &gio::Icon) -> Option<String> {
    let path = if let Some(themed) = icon.downcast_ref::<gio::ThemedIcon>() {
        themed.names().iter().find_map(|name| icons::lookup(name))
    } else {
        icon.downcast_ref::<gio::FileIcon>()?.file().path()
    };
    path.map(|path| path.to_string_lossy().into_owned())
}

pub fn sort_by_name(apps: &mut [App]) {
    apps.sort_by_cached_key(|app| app.name.to_lowercase());
}
