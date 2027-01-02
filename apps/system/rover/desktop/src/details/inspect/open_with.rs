use gio::prelude::*;
use luft_app::apps::App;
use luft_app::launch;
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::l10n::L10N;

const CONVERTER: &str = "com.lantharos.convertible.desktop";

#[derive(Serialize, Type)]
pub struct OpenWithApps {
    default: Option<App>,
    others: Vec<App>,
}

pub fn apps_for(path: &str) -> OpenWithApps {
    let Some(content_type) = gio::File::for_path(path)
        .query_info(
            gio::FILE_ATTRIBUTE_STANDARD_CONTENT_TYPE,
            gio::FileQueryInfoFlags::NONE,
            gio::Cancellable::NONE,
        )
        .ok()
        .and_then(|info| info.content_type())
    else {
        return OpenWithApps {
            default: None,
            others: Vec::new(),
        };
    };
    let default =
        gio::AppInfo::default_for_type(&content_type, false).and_then(|info| App::from_info(&info));
    let mut others: Vec<App> = gio::AppInfo::recommended_for_type(&content_type)
        .into_iter()
        .chain(gio::AppInfo::fallback_for_type(&content_type))
        .filter_map(|info| App::from_info(&info))
        .filter(|app| default.as_ref().is_none_or(|default| default.id != app.id))
        .collect();
    luft_app::apps::sort_by_name(&mut others);
    others.dedup_by(|a, b| a.id == b.id);
    OpenWithApps { default, others }
}

pub fn file_apps() -> Vec<App> {
    let mut apps = gio::AppInfo::all()
        .into_iter()
        .filter(|info| {
            info.should_show() && info.id().is_some_and(|id| !id.starts_with(crate::APP_ID))
        })
        .filter(|info| {
            info.supports_files()
                || (info.supports_uris()
                    && info.supported_types().iter().any(|mime| {
                        !mime.starts_with("x-scheme-handler/") && mime != "inode/directory"
                    }))
        })
        .filter_map(|info| App::from_info(&info))
        .collect::<Vec<_>>();
    luft_app::apps::sort_by_name(&mut apps);
    apps
}

pub fn launch(path: &str, app: &str, token: Option<&str>) -> Result<bool, String> {
    let app = gio_unix::DesktopAppInfo::new(app).ok_or_else(|| t!(L10N, "rover-apps-missing"))?;
    open_in(app.upcast_ref(), &gio::File::for_path(path), token)
}

pub fn launch_default(path: &str, token: Option<&str>) -> Result<bool, String> {
    let file = gio::File::for_path(path);
    let app = file
        .query_default_handler(gio::Cancellable::NONE)
        .map_err(|error| error.to_string())?;
    open_in(&app, &file, token)
}

pub fn converter_installed() -> bool {
    gio_unix::DesktopAppInfo::new(CONVERTER).is_some()
}

pub fn convert(paths: &[String], token: Option<&str>) -> Result<(), String> {
    let app = gio_unix::DesktopAppInfo::new(CONVERTER)
        .ok_or_else(|| t!(L10N, "rover-apps-converter-missing"))?;
    let files: Vec<gio::File> = paths.iter().map(gio::File::for_path).collect();
    launch::open_files(app.upcast_ref(), &files, token).map_err(|error| error.to_string())
}

fn open_in(app: &gio::AppInfo, file: &gio::File, token: Option<&str>) -> Result<bool, String> {
    if app.id().is_some_and(|id| id.starts_with(crate::APP_ID)) {
        return Ok(true);
    }
    launch::open_files(app, std::slice::from_ref(file), token)
        .map_err(|error| error.to_string())?;
    Ok(false)
}
