mod measure;
mod scope;

use std::path::Path;

use gio::prelude::*;
use luft_i18n::t;
use luft_software::apps::program;

use crate::l10n::L10N;

pub use measure::{Measurement, measure};

/// Whether a program file may run, or nothing when the file isn't a program.
pub fn program_allowed(path: &str) -> Option<bool> {
    let path = Path::new(path);
    program::inspect(path).map(|_| program::allowed(path))
}

pub fn set_program_allowed(path: &str, allowed: bool) -> Result<(), String> {
    let path = Path::new(path);
    if allowed {
        program::allow(path)
    } else {
        program::forbid(path)
    }
    .map_err(|error| error.to_string())
}

pub fn set_default_app(path: &str, app: &str) -> Result<(), String> {
    let content_type = gio::File::for_path(Path::new(path))
        .query_info(
            gio::FILE_ATTRIBUTE_STANDARD_CONTENT_TYPE,
            gio::FileQueryInfoFlags::NONE,
            gio::Cancellable::NONE,
        )
        .map_err(|error| error.to_string())?
        .content_type()
        .ok_or_else(|| t!(L10N, "rover-apps-no-default"))?;
    gio_unix::DesktopAppInfo::new(app)
        .ok_or_else(|| t!(L10N, "rover-apps-missing"))?
        .set_as_default_for_type(&content_type)
        .map_err(|error| error.to_string())
}
