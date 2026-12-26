use std::fs::{self, File};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::fs::syncfs;

use crate::disk::login::account::{Account, DIRECTORY, PRIVATE, local};
use crate::disk::login::credentials::devices;
use crate::disk::login::partition::device;
use crate::disk::login::people::{identity, provision};
use crate::disk::unlock::startup;
use crate::disk::unlock::{
    account::{self, DiskKeys, RECOVERY_FACTOR},
    luks,
};
use crate::disk::{home, layout};
use crate::paths;
use crate::system::host::{command::Tool, uuid};
use crate::system::secrets::secret::Secret;

/// The home of an account that was removed.
pub struct Kept {
    pub user: String,
    pub id: String,
    pub size: u64,
}

pub(super) fn archive() -> PathBuf {
    Path::new(home::STATE).join("retired")
}

fn image(id: &str) -> PathBuf {
    archive().join(format!("{id}.home"))
}

pub fn kept() -> Result<Vec<Kept>> {
    let mut homes = Vec::new();
    if !archive().try_exists()? {
        return Ok(homes);
    }
    identity::visit(&archive(), |former| {
        let stored = [image(&former.id), former.image()]
            .into_iter()
            .find_map(|image| image.metadata().ok());
        homes.push(Kept {
            size: stored.map_or(0, |stored| stored.blocks() * 512),
            user: former.user,
            id: former.id,
        });
    })?;
    homes.sort_by(|one, other| one.user.cmp(&other.user));
    Ok(homes)
}

impl Account {
    fn published(&self) -> PathBuf {
        Path::new(DIRECTORY).join(self.uid.to_string())
    }

    fn private(&self) -> PathBuf {
        Path::new(PRIVATE).join(&self.id)
    }
}

/// The home of `user`, who is only left in the system's list of people because removing the
/// account stopped at its last step. It's only named when no earlier account had the same name.
pub(super) fn unfinished(user: &str, uid: u32) -> Result<Option<String>> {
    ensure!(
        provision::adding()?.as_deref() != Some(user),
        "Finish account changes first"
    );
    let mut ids = Vec::new();
    identity::visit(&archive(), |former| {
        if former.user == user && former.uid == uid {
            ids.push(former.id);
        }
    })?;
    ensure!(!ids.is_empty(), "Different registered home");
    Ok(if ids.len() == 1 { ids.pop() } else { None })
}

/// The account a kept home belonged to, after undoing what's left of an attempt to bring it back.
fn former(partition: &Path, id: &str) -> Result<Account> {
    ensure!(uuid::is_uuid(id), "Invalid account identifier");
    let record = archive().join(id);
    let former: Account = serde_json::from_slice(&fs::read(&record)?)?;
    ensure!(former.id == id, "Mismatched account identifier");
    if former.published().try_exists()? && Account::read(former.uid)?.id == id {
        fs::remove_file(record)?;
        anyhow::bail!("{}'s account is back already", former.user);
    }
    withdraw(partition, &former)?;
    Ok(former)
}

fn withdraw(partition: &Path, former: &Account) -> Result<()> {
    home::lock_home(&former.id)?;
    former.clear_ready()?;
    for file in [former.verifier(), former.private()] {
        if file.try_exists()? {
            fs::remove_file(file)?;
        }
    }
    account::retire(partition, &former.id)?;
    if former.image().try_exists()? {
        fs::rename(former.image(), image(&former.id))?;
    }
    syncfs(File::open(archive())?)?;
    if provision::adding()?.as_ref() == Some(&former.user) {
        provision::forget(&former.user)?;
    }
    Ok(())
}

/// Deletes a kept home for good, starting with its keys.
pub(in crate::disk::login) fn erase(id: &str) -> Result<()> {
    let _lock = layout::wait_claim()?;
    former(&device()?, id)?;
    let image = image(id);
    if image.try_exists()? {
        Tool::new("cryptsetup")
            .args(["erase", "--batch-mode"])
            .arg(&image)
            .status()?;
        fs::remove_file(image)?;
    }
    fs::remove_file(archive().join(id))?;
    File::open(archive())?.sync_all()?;
    Ok(())
}

fn add_user(owner: &Account) -> Result<()> {
    ensure!(
        !identity::exists(&owner.user)?,
        "Someone else is called {} now",
        owner.user
    );
    provision::add(&owner.user)?;
    if !identity::group_exists(owner.gid)? {
        Tool::new("groupadd")
            .args(["--gid", &owner.gid.to_string(), "--", &owner.user])
            .status()?;
    }
    Tool::new("useradd")
        .args(["--no-create-home", "--password", "*"])
        .args(["--uid", &owner.uid.to_string()])
        .args(["--gid", &owner.gid.to_string()])
        .args(["--home-dir", &owner.target(), "--", &owner.user])
        .status()?;
    ensure!(
        local(&owner.user)? == (owner.uid, owner.gid),
        "Conflicting account identity"
    );
    identity::record()
}

fn enroll(
    owner: &Account,
    root: &Path,
    partition: &Path,
    access: &account::Access,
    keys: &DiskKeys,
) -> Result<()> {
    owner.check_owner(&root.join("home"))?;
    let recovery = root
        .join(".machine-access")
        .try_exists()?
        .then(|| owner.machine_key())
        .transpose()?;
    ensure!(
        recovery.is_some() || !luft_policy::Policy::load().encryption.needs_recovery(),
        luft_policy::MANAGED
    );
    let slot = startup::metadata(partition)?.free_slot()?;
    if owner.trusted_startup {
        let key = recovery
            .as_ref()
            .context("Trusted startup needs a recovery key, and this home has none")?;
        access.provision(partition, &owner.id, slot, RECOVERY_FACTOR, key)?;
    } else {
        access.provision(partition, &owner.id, slot, "", &keys.machine)?;
        if let Some(key) = &recovery {
            account::attach(partition, &owner.id, RECOVERY_FACTOR, &keys.machine, key)?;
        }
    }
    account::forget_devices(&owner.image(), &owner.id)?;
    devices::prepare(root, owner, keys, None)?;
    if recovery.is_some() {
        owner.mark_ready()?;
    }
    Ok(())
}

/// Brings a removed account back with its home, once its password opens that.
pub(in crate::disk::login) fn restore(
    id: &str,
    access: &account::Access,
    password: &Secret,
) -> Result<()> {
    let keys = DiskKeys::password(id, password)?;
    let _lock = layout::wait_claim()?;
    let partition = device()?;
    let former = former(&partition, id)?;
    ensure!(
        account::verify_password(&image(id), id, &keys.home).is_ok(),
        "That isn't {}'s password",
        former.user
    );
    provision::settle(&partition)?;
    let metadata = startup::metadata(&partition)?;
    ensure!(
        provision::pending_owner()?.is_none() && !metadata.has(luks::RECOVERY),
        "Finish account changes first"
    );
    ensure!(
        metadata.keyslots.len() <= 28,
        "Insufficient machine keyslots"
    );
    let owner = Account {
        trusted_startup: startup::required(&metadata)?,
        ..former
    };
    let build = || -> Result<()> {
        add_user(&owner)?;
        fs::rename(image(id), owner.image())?;
        syncfs(File::open(archive())?)?;
        home::with_home(
            &partition,
            id,
            home::Credential {
                factor: "",
                keys: &keys,
            },
            owner.trusted_startup,
            None,
            None,
            |root| enroll(&owner, Path::new(root), &partition, access, &keys),
        )?;
        home::lock_home(id)?;
        owner.provision_password(Some(password))?;
        let record = serde_json::to_vec(&owner)?;
        paths::write_private(&owner.private(), &record)?;
        syncfs(File::open(PRIVATE)?)?;
        paths::write_private(&owner.published(), &record)?;
        Ok(())
    };
    if let Err(error) = build() {
        if let Err(error) = withdraw(&partition, &owner) {
            eprintln!(
                "Couldn't take back the account for {}: {error:#}",
                owner.user
            );
        }
        return Err(error);
    }
    File::open(DIRECTORY)?.sync_all()?;
    provision::added()?;
    fs::remove_file(archive().join(id))?;
    File::open(archive())?.sync_all()?;
    Ok(())
}
