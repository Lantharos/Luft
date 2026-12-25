//! Holders: small Rover processes that outlive its window, one for each opened
//! file and unlocked vault, so they lock again when the screen locks or the
//! session ends even while Rover is closed. They hold no password or key: a
//! file is locked again with the recipients of the lock it opened with.
//!
//! An opened file's claim, `rover-open/<id>.held`, says which file the copy in
//! `rover-open/<id>` came from and how it's locked. Whoever holds the copy keeps
//! the claim locked with `flock`, from before the copy is written until it's
//! gone, and hands the lock to the holder as its descriptor 3.

mod claim;
mod file;
mod notice;
mod recent;
mod session;
mod vault;

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::os::fd::{AsRawFd, FromRawFd};
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub use claim::{Claim, Claimed, StoredStanza};
pub use recent::forget as forget_recent;
use zbus::Connection;

use super::files;
use super::lock::Lock;
use super::private;

pub const HOLD_FILE: &str = "--hold-file";
pub const HOLD_VAULT: &str = "--hold-vault";
const OPENED: &str = "rover-open";
const CLAIM_DESCRIPTOR: i32 = 3;

fn block_on(work: impl Future<Output = Result<(), String>>) -> Result<(), String> {
    super::keep_from_dumps();
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(files::failed)?
        .block_on(work)
}

/// The holder of an opened file, run as `rover --hold-file` with its claim as
/// descriptor 3.
pub fn hold_file() -> Result<(), String> {
    let claimed = Claimed::read(unsafe { File::from_raw_fd(CLAIM_DESCRIPTOR) })?;
    block_on(async {
        sweep().await;
        Ok(())
    })?;
    file::launch(&claimed)?;
    block_on(file::hold(claimed))
}

/// The holder of an unlocked vault, run as `rover --hold-vault` with the
/// vault's folder on standard input.
pub fn hold_vault() -> Result<(), String> {
    let mut folder = String::new();
    io::stdin()
        .read_to_string(&mut folder)
        .map_err(files::failed)?;
    block_on(vault::hold(PathBuf::from(folder)))
}

/// A new private place for an opened file's decrypted copy, claimed before
/// anything is written to it.
pub fn place_for(encrypted: &Path) -> io::Result<Claimed> {
    let folder = private::unique(OPENED)?;
    let name = files::unlocked_name(encrypted);
    Claimed::new(
        &folder,
        &folder.join(name.file_name().ok_or(io::ErrorKind::InvalidInput)?),
    )
}

pub fn spawn_file(claimed: Claimed) -> io::Result<()> {
    let descriptor = claimed.file.as_raw_fd();
    let mut command = holder(HOLD_FILE)?;
    unsafe {
        command.pre_exec(move || {
            let handed = if descriptor == CLAIM_DESCRIPTOR {
                libc::fcntl(descriptor, libc::F_SETFD, 0)
            } else {
                libc::dup2(descriptor, CLAIM_DESCRIPTOR)
            };
            if handed < 0 {
                return Err(io::Error::last_os_error());
            }
            Ok(())
        });
    }
    command.stdin(Stdio::null()).spawn().map(drop)
}

pub fn spawn_vault(folder: &Path) -> io::Result<()> {
    let mut child = holder(HOLD_VAULT)?.stdin(Stdio::piped()).spawn()?;
    let fed = child
        .stdin
        .take()
        .map(|mut stdin| stdin.write_all(folder.as_os_str().as_encoded_bytes()));
    fed.transpose().map(drop)
}

fn holder(flag: &str) -> io::Result<Command> {
    let mut command = Command::new(std::env::current_exe()?);
    command
        .arg(flag)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .process_group(0);
    Ok(command)
}

/// Removes an opened file's decrypted copy and every trace Rover knows of.
pub fn let_go(plain: &Path) {
    if let Some(folder) = plain.parent() {
        let _ = fs::remove_dir_all(folder);
        recent::forget(folder);
        let _ = fs::remove_file(claim::path_of(folder));
    }
    private::forget_thumbnails();
}

/// Where the changes made to a copy ended up.
enum Kept {
    InPlace,
    Beside(PathBuf),
}

/// Locks what a copy holds now into the file it came from, or beside it when
/// that file can't take it. Fails, keeping the copy, only when neither works.
fn keep_edits(plain: &Path, encrypted: &Path, lock: &Lock) -> Result<Kept, String> {
    files::store(plain, encrypted, lock)
        .map(|()| Kept::InPlace)
        .or_else(|_| files::store_beside(plain, encrypted, lock).map(Kept::Beside))
}

/// Cleans up after holders that ended without doing so themselves, as when
/// they crashed: a copy changed since it was last locked is locked first, and
/// a copy that can't be locked anywhere stays until it can.
async fn sweep() {
    let Ok(entries) = private::folder(OPENED).and_then(fs::read_dir) else {
        return;
    };
    for claimed in entries
        .flatten()
        .filter_map(|entry| Claimed::abandoned(&entry.path()))
    {
        let kept = match &claimed.claim {
            Some(Claim {
                encrypted,
                plain,
                header,
                editable: true,
                ..
            }) if newer(plain, encrypted) => match Lock::of(&claim::stanzas(header)) {
                Ok(Some(lock)) => {
                    let kept = keep_edits(plain, encrypted, &lock);
                    if let Ok(connection) = Connection::session().await {
                        notice::closed(&connection, encrypted, &kept).await;
                    }
                    kept.map(drop)
                }
                _ => Err(String::new()),
            },
            _ => Ok(()),
        };
        if kept.is_ok() {
            let _ = fs::remove_dir_all(&claimed.folder);
            recent::forget(&claimed.folder);
            let _ = fs::remove_file(claim::path_of(&claimed.folder));
        }
    }
}

fn newer(copy: &Path, encrypted: &Path) -> bool {
    let modified = |path: &Path| fs::metadata(path).and_then(|metadata| metadata.modified());
    matches!((modified(copy), modified(encrypted)), (Ok(copy), Ok(encrypted)) if copy > encrypted)
}
