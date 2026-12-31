use std::path::{Path, PathBuf};

use serde::Deserialize;
use serde_json::{Value, json};

pub use super::keep_hidden_suffix;
use super::{commands, files, keys, vault};
use crate::app::settings::Settings;
use crate::app::state::RoverState;

pub fn is_locked(path: &Path, directory: bool) -> bool {
    if directory {
        vault::is_vault(path)
    } else {
        files::is_locked(path)
    }
}

pub fn inside_locked(path: &Path) -> bool {
    path.ancestors().any(vault::is_vault)
        || path
            .canonicalize()
            .is_ok_and(|resolved| resolved != path && resolved.ancestors().any(vault::is_vault))
}

/// The encrypted folder that holds what used to be at `path`, or that `path` is in.
pub fn vault_of(path: &Path) -> Option<PathBuf> {
    path.ancestors()
        .flat_map(|folder| [folder.to_owned(), vault::locked_name(folder)])
        .find(|folder| vault::is_vault(folder))
}

pub fn open_folders() -> Vec<String> {
    vault::open_folders()
        .into_iter()
        .filter_map(|path| path.into_os_string().into_string().ok())
        .collect()
}

pub fn cancel_key() {
    keys::cancel();
}

/// The security key plugged in now, if it can lock files.
pub fn plugged_key() -> Option<keys::PluggedKey> {
    keys::plugged()
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
pub enum Request {
    Ways { path: String },
    Encrypt(commands::Encrypting),
    Decrypt(commands::Decrypting),
    Open(Opening),
    Lock { path: String },
    Enroll(commands::Enrolling),
    Change(commands::Changing),
    Share(Sharing),
    Mine,
    Idle { minutes: Option<u32> },
    Save { key: String, opens: Vec<String> },
    Print { key: String },
}

use commands::{Opening, Sharing};

impl Request {
    /// `touched` hears each touch a new key asks for.
    pub async fn run(self, touched: impl Fn(u8) + Send + 'static) -> Result<Value, String> {
        super::keep_from_dumps();
        match self {
            Request::Ways { path } => Ok(json!(commands::ways(&path)?)),
            Request::Enroll(input) => Ok(json!(commands::enroll(touched, input).await?)),
            Request::Encrypt(input) => {
                Ok(json!(commands::encrypt(RoverState::new(), input).await?))
            }
            Request::Decrypt(input) => commands::decrypt(RoverState::new(), input)
                .await
                .map(|()| Value::Null),
            Request::Open(input) => Ok(json!(commands::open(RoverState::new(), input).await?)),
            Request::Lock { path } => commands::lock(&path).map(|()| Value::Null),
            Request::Change(input) => commands::change(input).await.map(|()| Value::Null),
            Request::Share(input) => Ok(json!(commands::share(input).await?)),
            Request::Mine => Ok(json!(commands::my_key().await?)),
            Request::Idle { minutes } => {
                let mut settings = Settings::load();
                if let Some(minutes) = minutes {
                    settings.vault_idle_minutes = minutes;
                    settings.save()?;
                }
                Ok(json!(settings.vault_idle_minutes))
            }
            Request::Save { key, opens } => {
                Ok(json!(commands::save_recovery_key(key, opens).await?))
            }
            Request::Print { key } => Ok(json!(commands::print_recovery_key(key).await?)),
        }
    }
}
