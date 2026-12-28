mod opening;
mod sharing;

use std::path::{Path, PathBuf};

use age::secrecy::ExposeSecret;
use luft_i18n::t;
use serde::Deserialize;
use specta::Type;
use zeroize::Zeroizing;

pub use opening::{Opening, lock, open};
pub use sharing::{Sharing, my_key, print_recovery_key, save_recovery_key, share};

use super::files;
use super::keys::{self, PluggedKey};
use super::lock::seeds::{self, Seed};
use super::lock::{Key, RecoveryIdentity, Sealer, SecurityKey, Unlocked, Ways};
use super::unlocking::{Opener, Unlocking};
use super::vault;
use crate::app::events::ENCRYPTION_TOUCH;
use crate::app::state::RoverState;
use crate::files::operations::{OperationPhase, OperationType, OperationsQueue, Progress};
use crate::l10n::L10N;

#[derive(Deserialize, Type)]
pub struct Encrypting {
    paths: Vec<String>,
    password: Option<String>,
    keys: Vec<SecurityKey>,
}

#[derive(Deserialize, Type)]
pub struct Decrypting {
    paths: Vec<String>,
    unlocking: Unlocking,
}

#[derive(Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PasswordChange {
    Keep,
    Set { password: String },
    Remove,
}

#[derive(Deserialize, Type)]
pub struct Changing {
    path: String,
    unlocking: Unlocking,
    password: PasswordChange,
    keys: Vec<SecurityKey>,
}

#[derive(Deserialize, Type)]
pub struct Enrolling {
    pin: Option<String>,
}

pub fn ways(path: &str) -> Result<Ways, String> {
    let path = Path::new(path);
    if vault::is_vault(path) {
        vault::ways(path)
    } else {
        files::ways(path)
    }
}

pub fn plugged_key() -> Option<PluggedKey> {
    keys::plugged()
}

pub async fn enroll(
    state: RoverState,
    Enrolling { pin }: Enrolling,
) -> Result<SecurityKey, String> {
    super::keep_from_dumps();
    let events = state.events.clone();
    tokio::task::spawn_blocking(move || {
        let pin = pin.map(Zeroizing::new);
        keys::enroll(pin.as_deref().map(String::as_str), |step| {
            events.emit(ENCRYPTION_TOUCH, step);
        })
        .map_err(|problem| problem.message())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Encrypts each item and answers the recovery key that opens them, or
/// nothing when it was cancelled before any was done.
pub async fn encrypt(
    state: RoverState,
    Encrypting {
        paths,
        password,
        keys,
    }: Encrypting,
) -> Result<Option<String>, String> {
    super::keep_from_dumps();
    if password.is_none() && keys.is_empty() {
        return Err(t!(L10N, "rover-encryption-needs-a-way"));
    }
    let keys = enrolled(keys, &[])?;
    let sealer = Sealer::new();
    let (recovery, seed) = sealer.recovery();
    let key = Zeroizing::new(
        seeds::identity(&seed)
            .to_string()
            .expose_secret()
            .to_owned(),
    );
    let queue = state.queue.clone();
    let id = queue.start(
        OperationType::Encrypt,
        OperationPhase::Encrypting,
        paths.len(),
    );
    let any = tokio::task::spawn_blocking(move || {
        let password = password.map(Zeroizing::new);
        let password = password
            .as_deref()
            .map(|password| sealer.password(password.as_bytes()));
        let keys = keys
            .into_iter()
            .map(|(key, seed)| sealer.key(key, &seed))
            .collect();
        let lock = sealer.lock(password, keys, recovery);
        let check = RecoveryIdentity::new(seed);
        each(&queue, &id, &paths, |path, progress| {
            if path.is_dir() && !path.is_symlink() {
                vault::create(path, &lock, &check, progress).map(drop)
            } else {
                files::encrypt(path, &lock, &check, progress).map(drop)
            }
        })
    })
    .await
    .map_err(|error| error.to_string())??;
    Ok(any.then(|| key.to_string()))
}

/// The seed of every key new to a lock, which was added in this dialog.
fn enrolled(keys: Vec<SecurityKey>, kept: &[Key]) -> Result<Vec<(SecurityKey, Seed)>, String> {
    keys.into_iter()
        .filter(|key| {
            !kept
                .iter()
                .any(|known| known.key.credential == key.credential)
        })
        .map(|key| {
            let seed = keys::enrolled(&key).ok_or_else(|| t!(L10N, "rover-key-add-again"))?;
            Ok((key, seed))
        })
        .collect()
}

pub async fn decrypt(
    state: RoverState,
    Decrypting { paths, unlocking }: Decrypting,
) -> Result<(), String> {
    super::keep_from_dumps();
    let opener = Opener::new(unlocking).await?;
    let queue = state.queue.clone();
    let id = queue.start(
        OperationType::Decrypt,
        OperationPhase::Decrypting,
        paths.len(),
    );
    tokio::task::spawn_blocking(move || {
        each(&queue, &id, &paths, |path, progress| {
            if vault::is_vault(path) {
                vault::decrypt(path, &opener, progress).map(drop)
            } else {
                files::decrypt(path, &opener, progress).map(drop)
            }
        })
    })
    .await
    .map_err(|error| error.to_string())?
    .map(drop)
}

/// Works through `paths` as one operation, carrying on past an item that
/// fails, and fails only when none succeeded. Answers whether any did.
fn each(
    queue: &OperationsQueue,
    id: &str,
    paths: &[String],
    mut work: impl FnMut(&Path, &Progress) -> Result<(), String>,
) -> Result<bool, String> {
    let sizes: Vec<vault::Size> = paths.iter().map(|path| size(Path::new(path))).collect();
    queue.set_totals(
        id,
        sizes.iter().map(|size| size.bytes).sum(),
        sizes.iter().map(|size| size.items).sum(),
    );
    let progress = Progress::new(queue, id);
    let (mut bytes, mut items) = (0, 0);
    let mut result = Ok(());
    let mut succeeded = false;
    for (path, size) in paths.iter().zip(&sizes) {
        if let Err(cancelled) = queue.guard(id) {
            result = Err(cancelled);
            break;
        }
        let path = Path::new(path);
        progress.start(path, bytes, items);
        match work(path, &progress) {
            Ok(()) => succeeded = true,
            Err(error) => result = Err(error),
        }
        bytes += size.bytes;
        items += size.items;
    }
    let finished = queue.finish(id, result);
    if succeeded {
        return Ok(true);
    }
    finished.map(|()| false)
}

fn size(path: &Path) -> vault::Size {
    if path.is_dir() {
        let inside = vault::measure(path);
        vault::Size {
            bytes: inside.bytes,
            items: inside.items + 1,
        }
    } else {
        vault::Size {
            bytes: std::fs::metadata(path).map_or(0, |metadata| metadata.len()),
            items: 1,
        }
    }
}

pub async fn change(
    Changing {
        path,
        unlocking,
        password,
        keys,
    }: Changing,
) -> Result<(), String> {
    super::keep_from_dumps();
    let opener = Opener::new(unlocking).await?;
    tokio::task::spawn_blocking(move || {
        let path = PathBuf::from(path);
        let is_vault = vault::is_vault(&path);
        let locked = if is_vault {
            vault::unlock_file(&path)
        } else {
            path.clone()
        };
        files::read_header(&locked, &opener)?;
        let Unlocked { lock, lock_key, .. } = opener
            .unlocked()
            .ok_or_else(|| t!(L10N, "rover-encryption-not-luft"))?;
        let sealer = Sealer::of(lock_key);
        let added = enrolled(keys.clone(), &lock.keys)?;
        let keys = keys
            .into_iter()
            .filter_map(|key| {
                lock.keys
                    .iter()
                    .find(|known| known.key.credential == key.credential)
                    .cloned()
                    .or_else(|| {
                        added
                            .iter()
                            .find(|(new, _)| new.credential == key.credential)
                            .map(|(new, seed)| sealer.key(new.clone(), seed))
                    })
            })
            .collect::<Vec<Key>>();
        let password = match password {
            PasswordChange::Keep => lock.password.clone(),
            PasswordChange::Set { password } => {
                Some(sealer.password(Zeroizing::new(password).as_bytes()))
            }
            PasswordChange::Remove => None,
        };
        if password.is_none() && keys.is_empty() {
            return Err(t!(L10N, "rover-encryption-needs-a-way"));
        }
        let changed = sealer.lock(password, keys, lock.recovery.clone());
        files::rewrite(&locked, &opener, &changed)
    })
    .await
    .map_err(|error| error.to_string())?
}
