use std::fs::{OpenOptions, Permissions};
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::app::state::RoverState;
use crate::encryption::files::{self, failed};
use crate::encryption::hold::{self, Claim, Claimed, StoredStanza};
use crate::encryption::unlocking::{Opener, Unlocking};
use crate::encryption::vault;

const PRIVATE: u32 = 0o600;
const READ_ONLY: u32 = 0o400;

#[derive(Deserialize, Type)]
pub struct Opening {
    path: String,
    unlocking: Unlocking,
    token: Option<String>,
}

#[derive(Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Opened {
    File,
    Folder { path: String },
}

pub async fn open(
    state: RoverState,
    Opening {
        path,
        unlocking,
        token,
    }: Opening,
) -> Result<Opened, String> {
    crate::encryption::keep_from_dumps();
    let opener = Opener::new(unlocking).await?;
    let idle = state.settings.read().vault_idle();
    tokio::task::spawn_blocking(move || {
        let path = PathBuf::from(path);
        if vault::is_vault(&path) {
            let folder = vault::folder_of(&path);
            if !vault::open_folders().contains(&folder) {
                vault::unlock(&path, &opener, idle)?;
                hold::spawn_vault(&folder).map_err(failed)?;
            }
            return Ok(Opened::Folder {
                path: folder.to_string_lossy().into_owned(),
            });
        }
        let mut claimed = hold::place_for(&path).map_err(failed)?;
        let plain = claimed.plain.clone();
        let opened = open_into(&path, &plain, &opener, &mut claimed, token)
            .and_then(|()| hold::spawn_file(claimed).map_err(failed));
        if opened.is_err() {
            hold::let_go(&plain);
        }
        opened.map(|()| Opened::File)
    })
    .await
    .map_err(|error| error.to_string())?
}

fn open_into(
    path: &Path,
    plain: &Path,
    opener: &Opener,
    claimed: &mut Claimed,
    token: Option<String>,
) -> Result<(), String> {
    let written = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(PRIVATE)
        .open(plain)
        .map_err(failed)?;
    files::open(path, opener, written)?;
    let unlocked = opener.unlocked();
    let editable = unlocked.is_some();
    if !editable {
        std::fs::set_permissions(plain, Permissions::from_mode(READ_ONLY)).map_err(failed)?;
    }
    claimed.write(Claim {
        encrypted: path.to_path_buf(),
        plain: plain.to_path_buf(),
        editable,
        token,
        header: unlocked
            .map(|unlocked| unlocked.header.iter().map(StoredStanza::of).collect())
            .unwrap_or_default(),
    })
}

pub fn lock(path: &str) -> Result<(), String> {
    vault::lock(Path::new(path))
}
