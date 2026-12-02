//! Folders in the runtime folder, which lives in memory and only for as long
//! as the person is signed in, for what must never reach the disk.

use std::fs::{self, DirBuilder};
use std::io;
use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
use std::path::PathBuf;

use super::files::hex;
use super::lock::seeds;

const PRIVATE: u32 = 0o700;

pub fn folder(name: &str) -> io::Result<PathBuf> {
    let runtime = dirs::runtime_dir().ok_or(io::ErrorKind::NotFound)?;
    let folder = runtime.join(name);
    match DirBuilder::new().mode(PRIVATE).create(&folder) {
        Err(error) if error.kind() != io::ErrorKind::AlreadyExists => return Err(error),
        _ => {}
    }
    fs::set_permissions(&folder, fs::Permissions::from_mode(PRIVATE))?;
    Ok(folder)
}

/// Takes away the thumbnails made of decrypted files, which stay in memory.
pub fn forget_thumbnails() {
    if let Some(root) = luft_app::thumbnails::private_root() {
        let _ = fs::remove_dir_all(root);
    }
}

/// A new folder inside `name` that only this person reaches, under a name
/// nobody can guess.
pub fn unique(name: &str) -> io::Result<PathBuf> {
    let folder = folder(name)?.join(hex(&seeds::random::<16>()));
    DirBuilder::new().mode(PRIVATE).create(&folder)?;
    Ok(folder)
}
