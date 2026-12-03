use std::path::Path;

use luft_policy::Policy;
use luft_software::apps::folder;

use super::{OpenedFile, save_icon};

pub(super) fn app_folder(path: &str) -> Option<OpenedFile> {
    let app = folder::inspect(Path::new(path))?;
    Some(OpenedFile::AppFolder {
        path: path.to_owned(),
        icon: app
            .icon
            .as_ref()
            .and_then(|icon| save_icon(&icon.bytes, icon.extension)),
        size: folder::size(Path::new(path)),
        name: app.name,
        summary: app.summary,
        version: app.version,
        graphical: app.graphical,
        runs_here: app.runs_here,
        blocked: !Policy::load().apps.downloaded,
    })
}
