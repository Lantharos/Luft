use std::fs::{self, Permissions};
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;

use luft_i18n::t;
use serde::Deserialize;
use serde_json::Value;
use specta::Type;

use crate::l10n::L10N;

#[derive(Deserialize, Clone, Copy, Type)]
#[serde(rename_all = "lowercase")]
pub enum StoreName {
    Settings,
    Session,
    Files,
}

#[derive(Deserialize, Type)]
pub struct Read {
    name: StoreName,
}

#[derive(Deserialize, Type)]
pub struct Write {
    name: StoreName,
    value: Value,
}

#[derive(Deserialize, Type)]
pub struct Backup {
    name: String,
}

fn failed(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn file(name: StoreName) -> &'static str {
    match name {
        StoreName::Settings => "draft/settings.json",
        StoreName::Session => "draft/session.json",
        StoreName::Files => "draft/files-session.json",
    }
}

pub fn backups() -> Result<PathBuf, String> {
    let folder = dirs::state_dir()
        .ok_or_else(|| t!(L10N, "draft-error-no-state-folder"))?
        .join("draft")
        .join("backups");
    fs::create_dir_all(&folder).map_err(failed)?;
    fs::set_permissions(&folder, Permissions::from_mode(0o700)).map_err(failed)?;
    Ok(folder)
}

pub fn read(Read { name }: Read) -> Result<Value, String> {
    Ok(luft_app::settings::load(file(name)).unwrap_or(Value::Null))
}

pub fn write(Write { name, value }: Write) -> Result<(), String> {
    luft_app::settings::save(file(name), &value)
}

pub fn remove_backup(Backup { name }: Backup) -> Result<(), String> {
    if name.contains('/') || name.starts_with('.') {
        return Err(t!(L10N, "draft-error-not-backup"));
    }
    match fs::remove_file(backups()?.join(name)) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(failed(error)),
        _ => Ok(()),
    }
}
