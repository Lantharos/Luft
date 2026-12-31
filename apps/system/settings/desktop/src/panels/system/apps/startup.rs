use gio::prelude::*;

use luft_app::apps::{self, App};

pub fn installed_apps() -> Vec<App> {
    let mut apps: Vec<App> = gio::AppInfo::all()
        .iter()
        .filter(|app| app.should_show())
        .filter_map(App::from_info)
        .collect();
    apps::sort_by_name(&mut apps);
    apps
}
