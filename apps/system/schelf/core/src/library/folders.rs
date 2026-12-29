use luft_software::apps::folder;

use super::{InstalledApp, Source};

pub fn installed() -> Vec<InstalledApp> {
    folder::list()
        .into_iter()
        .map(|app| InstalledApp {
            key: format!("folder/{}", app.id),
            source: Source::Folder,
            desktop: Some(format!("{}.desktop", app.id)),
            other_desktops: Vec::new(),
            name: app.name,
            summary: app.summary,
            icon: app.icon.map(|icon| icon.to_string_lossy().into_owned()),
            version: app.version,
            size: app.size,
            origin: app.path.to_string_lossy().into_owned(),
            installation: None,
            reference: None,
            package: None,
            path: Some(app.program.to_string_lossy().into_owned()),
            commands: Vec::new(),
            services: Vec::new(),
            listing: None,
            id: app.id,
        })
        .collect()
}
