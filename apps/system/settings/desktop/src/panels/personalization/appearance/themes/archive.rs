use std::fs::{self, File};
use std::io::BufReader;
use std::path::{Path, PathBuf};

use luft_i18n::t;
use luft_unpack::{Rules, unpack_tar};

use super::files::{self, FOLDER, failed};
use super::keys::{LOOK, stills_of_live};
use super::settings::{Source, Values};
use super::store::{self, Folders, THEME_FILE, ThemeFile};
use crate::L10N;

pub const EXTENSION: &str = "luft-theme";
const RULES: Rules = Rules {
    max_bytes: 4 * 1024 * 1024 * 1024,
    max_entries: 10_000,
    outward_links: false,
    keep_metadata: false,
};

pub fn export(
    name: &str,
    settings: &Values,
    target: &Path,
    shared: &[PathBuf],
) -> Result<(), String> {
    let mut settings = settings.clone();
    let packed = files::pack(&mut settings, shared);
    let theme = serde_json::to_vec_pretty(&ThemeFile {
        name: name.to_owned(),
        settings,
    })
    .map_err(failed)?;
    let mut archive = tar::Builder::new(File::create(target).map_err(failed)?);
    let mut header = tar::Header::new_gnu();
    header.set_size(theme.len() as u64);
    header.set_mode(0o644);
    archive
        .append_data(&mut header, THEME_FILE, theme.as_slice())
        .map_err(failed)?;
    for (source, name) in packed {
        archive
            .append_path_with_name(source, format!("{FOLDER}/{name}"))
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
    if !files::valid_contents(staging.path()) {
        return Err(unreadable(()));
    }
    let mut theme = store::read(staging.path()).map_err(unreadable)?;
    let known = theme.settings.iter().all(|(schema, values)| {
        LOOK.iter().any(|group| {
            group.schema == schema && values.keys().all(|key| group.keys.contains(&key.as_str()))
        })
    });
    if !known
        || theme.name.trim().is_empty()
        || theme.name.len() > 200
        || theme.name.chars().any(char::is_control)
        || !files::valid_sources(&theme.settings, staging.path())
    {
        return Err(unreadable(()));
    }
    source
        .resolve(LOOK, &theme.settings, &stills_of_live(&theme.settings))
        .map_err(unreadable)?;
    let packed = staging.path().join(FOLDER);
    if packed.is_dir() {
        fs::create_dir_all(&folders.wallpapers).map_err(failed)?;
        let wallpapers = files::free_folder(&folders.wallpapers, &theme.name);
        fs::rename(&packed, &wallpapers).map_err(failed)?;
        files::unpack(&mut theme.settings, &wallpapers);
        store::write(staging.path(), &theme)?;
    }
    let id = folders.free_id(&theme.name);
    folders.settle(staging, &id)?;
    Ok(id)
}
