use std::io::ErrorKind;
use std::path::Path;

use anyhow::Result;

use crate::install::configure::account::HOMES;
use crate::install::configure::keyring;
use crate::phase;
use crate::system::accounts::uid_of;
use crate::system::command::Tool;

/// Removes the account a claim was making when it stopped.
pub fn undo(state_dir: &Path) -> Result<()> {
    let Some(user) = phase::unfinished_claim(state_dir) else {
        return Ok(());
    };
    match std::fs::remove_dir_all(Path::new(HOMES).join(&user)) {
        Err(error) if error.kind() != ErrorKind::NotFound => return Err(error.into()),
        _ => {}
    }
    if uid_of(&user).is_some() {
        Tool::new("userdel")
            .args(["--force", "--remove", &user])
            .run()?;
    }
    keyring::forget_handoffs()
}
