use std::fs::File;
use std::io::BufReader;
use std::path::Path;

use luft_i18n::t;
use luft_unpack::{Rules, unpack_tar};

use super::files::{FOLDER, failed};
use super::keys::{LOOK, stills_of_live};
use super::settings::Source;
use super::store::{self, Folders, THEME_FILE};
use crate::L10N;

pub const EXTENSION: &str = "luft-theme";
const RULES: Rules = Rules {
    max_bytes: 4 * 1024 * 1024 * 1024,
    max_entries: 10_000,
    outward_links: false,
    keep_metadata: false,
};

pub fn export(folder: &Path, target: &Path) -> Result<(), String> {
    let mut archive = tar::Builder::new(File::create(target).map_err(failed)?);
    archive
        .append_path_with_name(folder.join(THEME_FILE), THEME_FILE)
        .map_err(failed)?;
    if folder.join(FOLDER).is_dir() {
        archive
            .append_dir_all(FOLDER, folder.join(FOLDER))
            .map_err(failed)?;
    }
    archive.finish().map_err(failed)
}

fn unreadable(_: impl std::fmt::Debug) -> String {
    t!(L10N, "desktop-themes-unreadable")
}

pub fn install(source: &Source, folders: &Folders, archive: &Path) -> Result<String, String> {
    let staging = folders.staging()?;
    let reader = BufReader::new(File::open(archive).map_err(failed)?);
    unpack_tar(reader, staging.path(), RULES, |_| {}).map_err(unreadable)?;
    let theme = store::read(staging.path()).map_err(unreadable)?;
    source
        .resolve(LOOK, &theme.settings, &stills_of_live(&theme.settings))
        .map_err(unreadable)?;
    let id = folders.free_id(&theme.name);
    folders.settle(staging, &id)?;
    Ok(id)
}
