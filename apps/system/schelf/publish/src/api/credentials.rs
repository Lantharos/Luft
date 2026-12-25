use std::collections::BTreeMap;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::STORE_ORIGIN;
use super::dashboard::text;
use crate::error::{Error, Result};

/// A sign-in kept on this computer for one store.
#[derive(Serialize, Deserialize, Clone)]
pub struct Stored {
    pub token: String,
    pub login: String,
}

/// Where the sign-in to schelf.store is kept.
pub trait SignIn: Sync {
    fn stored(&self) -> std::result::Result<Option<Stored>, String>;

    /// Keeps `token`, which signs in `account` as the store describes it.
    fn store(&self, token: &str, account: &Value) -> std::result::Result<(), String>;

    fn forget(&self) -> std::result::Result<(), String>;
}

static KEEPER: OnceLock<&'static dyn SignIn> = OnceLock::new();

/// Keeps the sign-in to schelf.store in `keeper` instead of a private file.
pub fn keep_sign_in_with(keeper: &'static dyn SignIn) {
    let _ = KEEPER.set(keeper);
}

fn keeper(api: &str) -> Option<&'static dyn SignIn> {
    KEEPER.get().copied().filter(|_| api == STORE_ORIGIN)
}

/// The client a sign-in to `api` is asked for as: the Schelf app when it's kept with the app's.
pub fn client(api: &str) -> &'static str {
    if keeper(api).is_some() {
        "schelf-app"
    } else {
        "schelf-cli"
    }
}

type Credentials = BTreeMap<String, Stored>;

fn directory() -> PathBuf {
    if cfg!(windows) {
        let roaming = std::env::var_os("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| {
                dirs::home_dir()
                    .unwrap_or_default()
                    .join("AppData")
                    .join("Roaming")
            });
        return roaming.join("schelf");
    }
    std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join(".config"))
        .join("schelf")
}

fn file() -> PathBuf {
    directory().join("credentials.json")
}

fn read_all() -> Credentials {
    std::fs::read_to_string(file())
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn remove(path: &Path) -> std::io::Result<()> {
    match std::fs::remove_file(path) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

/// Replaces `path` with a file only you can read from the moment it exists.
fn write_private(path: &Path, text: &str) -> std::io::Result<()> {
    let partial = path.with_extension("partial");
    remove(&partial)?;
    let mut options = std::fs::File::options();
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    options.open(&partial)?.write_all(text.as_bytes())?;
    std::fs::rename(&partial, path)
}

fn write_all(all: &Credentials) -> std::io::Result<()> {
    let text = serde_json::to_string_pretty(all).expect("credentials serialise");
    std::fs::create_dir_all(directory())?;
    write_private(&file(), &text)
}

pub fn stored_session(api: &str) -> Result<Option<Stored>> {
    match keeper(api) {
        Some(keeper) => keeper.stored().map_err(Error::Other),
        None => Ok(read_all().remove(api)),
    }
}

pub fn store_session(api: &str, token: &str, account: &Value) -> Result<()> {
    if let Some(keeper) = keeper(api) {
        return keeper.store(token, account).map_err(Error::Other);
    }
    let login = account["github"]
        .as_str()
        .unwrap_or_else(|| text(&account["user"], "email"));
    let mut all = read_all();
    all.insert(
        api.to_owned(),
        Stored {
            token: token.to_owned(),
            login: login.to_owned(),
        },
    );
    Ok(write_all(&all)?)
}

pub fn forget_session(api: &str) -> Result<()> {
    if let Some(keeper) = keeper(api) {
        return keeper.forget().map_err(Error::Other);
    }
    let mut all = read_all();
    all.remove(api);
    Ok(if all.is_empty() {
        remove(&file())
    } else {
        write_all(&all)
    }?)
}
