mod kept;
pub use kept::{Kept, kept};
pub(in crate::disk::login) use kept::{erase, restore};

use std::fs::{self, File};
use std::path::Path;

use anyhow::{Result, ensure};
use rustix::fs::syncfs;

use crate::disk::login::account::{Account, DIRECTORY, PRIVATE, local};
use crate::disk::login::credentials::{devices, fingerprint};
use crate::disk::login::partition::device;
use crate::disk::login::people::{provision, registration};
use crate::disk::login::requirements::policy;
use crate::disk::unlock::{account, startup};
use crate::disk::{home, layout};
use crate::system::host::blocks;
use crate::system::secrets::secret::Secret;

pub(in crate::disk::login) fn has_process(owned: impl Fn(u32) -> bool) -> bool {
    let Ok(entries) = fs::read_dir("/proc") else {
        return false;
    };
    entries.flatten().any(|entry| {
        let name = entry.file_name();
        name.to_str()
            .is_some_and(|s| s.bytes().all(|b| b.is_ascii_digit()))
            && entry
                .metadata()
                .is_ok_and(|meta| owned(std::os::unix::fs::MetadataExt::uid(&meta)))
    })
}

pub fn retire(user: &str, id: &str, authorizer: &str, recovery: &Secret) -> Result<()> {
    let _lock = layout::wait_claim()?;
    let partition = device()?;
    let (uid, _) = local(user)?;
    let owner = Account::read(uid)?;
    ensure!(
        owner.user == user && owner.id == id,
        "Different registered home"
    );
    let admin = Account::named(authorizer)?;
    ensure!(
        admin.id != owner.id,
        "Authorize retirement from another account"
    );
    let access = admin.access(&partition, recovery)?;
    home::with_access(&partition, &access, || {
        admin.verify()?;
        archive(owner, &partition)
    })
}

/// Removes an account that an administrator who is signed in asked to, and says which home it had,
/// when that's certain.
pub(in crate::disk::login) fn authorized(user: &str, admin: &Account) -> Result<Option<String>> {
    let _lock = layout::wait_claim()?;
    ensure!(admin.active()?, "Different active administrator required");
    let (uid, _) = local(user)?;
    if !Path::new(DIRECTORY).join(uid.to_string()).try_exists()? {
        return kept::unfinished(user, uid);
    }
    let owner = Account::named(user)?;
    ensure!(
        admin.id != owner.id,
        "Different active administrator required"
    );
    let id = owner.id.clone();
    archive(owner, &device()?)?;
    Ok(Some(id))
}

fn archive(owner: Account, partition: &Path) -> Result<()> {
    let uid = owner.uid;
    let id = &owner.id;
    let (mount, name) = home::home(id);
    ensure!(
        !Path::new(&format!("/run/user/{uid}")).try_exists()?
            && !has_process(|owner| owner == uid)
            && blocks::mount_at(&owner.target()).is_none()
            && blocks::mount_at(&mount).is_none()
            && !Path::new("/dev/mapper").join(name).try_exists()?,
        "Sign out before retiring a home"
    );

    provision::settle(partition)?;
    let header = startup::metadata(partition)?;
    ensure!(
        startup::required(&header)? == owner.trusted_startup
            && header.passphrase_slots().is_empty()
            && !owner.changing().try_exists()?
            && !Path::new(PRIVATE).join(".provision").try_exists()?,
        "Finish the pending storage change first"
    );
    let archive = kept::archive();
    registration::directory(&archive)?;
    let record = Path::new(PRIVATE).join(id);
    let saved = archive.join(id);
    let image = owner.image();
    let retired = archive.join(format!("{id}.home"));
    if saved.try_exists()? {
        ensure!(
            !record.try_exists()?
                && serde_json::from_slice::<Account>(&fs::read(&saved)?)? == owner,
            "Retired account does not match"
        );
    } else {
        owner.verify()?;
        ensure!(
            image.is_file() && !retired.try_exists()?,
            "Missing or conflicting home"
        );
        fs::rename(&record, &saved)?;
        syncfs(File::open(&archive)?)?;
    }
    if owner.verifier().try_exists()? {
        fs::remove_file(owner.verifier())?;
    }
    owner.clear_failures()?;
    owner.clear_ready()?;
    policy::dismiss(&owner)?;
    fingerprint::forget(&owner)?;
    account::retire(partition, id)?;
    if image.try_exists()? {
        ensure!(!retired.try_exists()?, "Conflicting retired home");
        fs::rename(&image, &retired)?;
    }
    ensure!(retired.is_file(), "Missing retired home");
    syncfs(File::open(&archive)?)?;
    devices::retire(&owner)?;
    owner.complete_activation()?;
    fs::remove_file(Path::new(DIRECTORY).join(uid.to_string()))?;
    File::open(DIRECTORY)?.sync_all()?;
    Ok(())
}
