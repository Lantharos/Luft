pub mod opening;
pub mod program;

use gio::prelude::*;
use luft_app::apps::{App, custom_icon};
use luft_i18n::t;
use schelf_core::library::{self, InstalledApp, Source};

use crate::l10n::L10N;

/// Flatpak apps by the name and icon their menu entries give them, and
/// every app with the icon you chose for it.
pub fn installed() -> Vec<InstalledApp> {
    let mut apps = library::installed();
    for app in &mut apps {
        if !app.other_desktops.is_empty()
            && let Some(primary) = app.desktop.as_mut()
        {
            let visible = |id: &String| {
                gio_unix::DesktopAppInfo::new(id)
                    .is_some_and(|info| info.should_show() && !info.is_hidden())
            };
            if !visible(primary)
                && let Some(other) = app.other_desktops.iter_mut().find(|id| visible(id))
            {
                std::mem::swap(primary, other);
            }
        }
        let Some(desktop) = app.desktop.clone() else {
            continue;
        };
        if app.source == Source::Flatpak
            && let Some(info) = gio_unix::DesktopAppInfo::new(&desktop)
        {
            app.summary = info.description().map(|text| text.to_string());
            let named = App::new(desktop.clone(), &info);
            app.name = named.name;
            app.icon = named.icon;
        }
        if let Some(icon) = custom_icon(&desktop) {
            app.icon = Some(icon.to_string_lossy().into_owned());
        }
    }
    apps.sort_by_cached_key(|app| app.name.to_lowercase());
    apps
}

fn launch_desktop(desktop: &str, token: Option<&str>) -> Result<(), String> {
    let info =
        gio_unix::DesktopAppInfo::new(desktop).ok_or_else(|| t!(L10N, "desktop-app-gone"))?;
    luft_app::launch::start(info.upcast_ref(), &[], token).map_err(|error| error.to_string())
}

pub fn restart(id: &str, desktop: &str, token: Option<&str>) -> Result<(), String> {
    luft_sandbox::quit(id)?;
    launch_desktop(desktop, token)
}
