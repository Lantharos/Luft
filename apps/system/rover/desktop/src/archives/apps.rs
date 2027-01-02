use std::path::Path;

use gio::prelude::*;
use luft_app::launch;
use luft_i18n::t;
use luft_software::apps::folder;

use crate::l10n::L10N;

const PARCEL: &str = "com.lantharos.schelf.parcel.desktop";

/// Whether a folder an archive held is an app.
pub fn holds(path: &Path) -> bool {
    path.symlink_metadata().is_ok_and(|info| info.is_dir()) && folder::is_app(path)
}

/// Opens an app's folder in Parcel, which offers to install it.
pub fn offer(path: &Path, token: Option<&str>) -> Result<(), String> {
    let parcel =
        gio_unix::DesktopAppInfo::new(PARCEL).ok_or_else(|| t!(L10N, "rover-apps-missing"))?;
    launch::open_files(parcel.upcast_ref(), &[gio::File::for_path(path)], token)
        .map_err(|error| error.to_string())
}
