use std::collections::HashSet;

use crate::apps::appimage::{self, AppImage, Available};
use crate::apps::flatpak;

/// The newer versions of AppImages that update themselves, leaving out the `managed` ones.
pub fn appimages(managed: &HashSet<String>) -> Vec<(AppImage, Available)> {
    let apps: Vec<AppImage> = appimage::list()
        .into_iter()
        .filter(|app| app.updatable && !managed.contains(&app.id))
        .collect();
    std::thread::scope(|scope| {
        let checks: Vec<_> = apps
            .into_iter()
            .map(|app| {
                scope.spawn(move || {
                    appimage::check(&app)
                        .ok()
                        .flatten()
                        .map(|available| (app, available))
                })
            })
            .collect();
        checks
            .into_iter()
            .filter_map(|check| check.join().ok().flatten())
            .collect()
    })
}

pub fn count() -> usize {
    std::thread::scope(|scope| {
        let flatpaks = scope.spawn(|| flatpak::updates().map(|updates| updates.len()).unwrap_or(0));
        let appimages = scope.spawn(|| appimages(&HashSet::new()).len());
        flatpaks.join().unwrap_or(0) + appimages.join().unwrap_or(0)
    })
}
