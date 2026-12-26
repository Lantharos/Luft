use std::fs::{self, File};
use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{activation, devices, password};
use crate::disk::login::account::{Account, PRIVATE};
use crate::disk::login::partition::device;
use crate::disk::login::requirements::policy;
use crate::disk::unlock::{
    account::{self, Authority, DiskKeys, RECOVERY_FACTOR, recovery},
    keys, startup, volume,
};
use crate::disk::{home, layout};
use crate::paths;
use crate::system::secrets::secret::Secret;

impl Account {
    fn ready_file(&self) -> std::path::PathBuf {
        Path::new(PRIVATE).join(format!("{}.recovery", self.id))
    }

    pub(in crate::disk::login) fn clear_ready(&self) -> Result<()> {
        if self.ready_file().try_exists()? {
            fs::remove_file(self.ready_file())?;
            File::open(PRIVATE)?.sync_all()?;
        }
        Ok(())
    }

    pub(in crate::disk::login) fn has_recovery(&self) -> Result<bool> {
        Ok(self.ready_file().try_exists()?)
    }

    pub(in crate::disk::login) fn remember_access(
        &self,
        root: &Path,
        phrase: &Secret,
    ) -> Result<()> {
        let key = activation::personal(self, phrase)?.machine;
        account::Access::personal(&device()?, &self.id, &key)?;
        account::verify_recovery(&self.image(), phrase)?;
        paths::write_private(&root.join(".machine-access"), key.bytes())?;
        File::open(root)?.sync_all()?;
        if self.trusted_startup {
            self.keep_startup_key()?;
        }
        policy::dismiss(self)?;
        self.mark_ready()
    }

    pub(in crate::disk::login) fn mark_ready(&self) -> Result<()> {
        paths::write_private(&self.ready_file(), b"")?;
        File::open(PRIVATE)?.sync_all()?;
        Ok(())
    }

    pub(in crate::disk::login) fn machine_key(&self) -> Result<account::SlotKey> {
        let mount = home::home(&self.id).0;
        account::SlotKey::from_secret(Secret::new(fs::read(
            Path::new(&mount).join(".machine-access"),
        )?))
    }

    pub(in crate::disk::login) fn keep_startup_key(&self) -> Result<()> {
        volume::remember(&self.id, &self.machine_key()?)
    }

    pub(in crate::disk::login) fn confirm(&self, password: &Secret) -> Result<()> {
        ensure!(
            self.active()?
                && password::authenticate(&self.user, password, None, false)?
                    == luft_sign_in_wire::Admission::Ready,
            "Confirm your account password"
        );
        ensure!(
            !self.trusted_startup || startup::verified(&device()?)?,
            "Restart with trusted startup first"
        );
        Ok(())
    }

    pub(in crate::disk::login) fn authorize(&self, password: &Secret) -> Result<account::Access> {
        self.confirm(password)?;
        let partition = device()?;
        if self.trusted_startup {
            account::Access::personal(&partition, &self.id, &self.machine_key()?)
        } else {
            let keys = DiskKeys::password(&self.id, password)?;
            account::Access::password(&partition, &self.id, &keys.machine)?
                .context("Invalid password")
        }
    }
}

pub fn replace(uid: u32, password: &Secret, phrase: &Secret) -> Result<()> {
    let owner = Account::read(uid)?;
    owner.confirm(password)?;
    let credentials = DiskKeys::password(&owner.id, password)?;
    let phrase = keys::recovery_key(phrase)?;
    let _lock = layout::wait_claim()?;
    let owner = Account::read(uid)?;
    ensure!(
        owner.active()? && !owner.changing().try_exists()?,
        "Sign in with your password first"
    );
    install(&owner, &credentials, &phrase)
}

pub(in crate::disk::login) fn install(
    owner: &Account,
    credentials: &DiskKeys,
    phrase: &Secret,
) -> Result<()> {
    let mount = home::home(&owner.id).0;
    let root = Path::new(&mount);
    devices::reconcile(owner, root, "")?;
    let partition = device()?;
    let pending = root.join(".new-recovery");
    if pending.try_exists()? {
        resume(owner, root, credentials, &partition)?;
    }
    let private = account::verify_password(&owner.image(), &owner.id, &credentials.home)?;
    let header = startup::metadata(&partition)?;
    ensure!(
        startup::required(&header)? == owner.trusted_startup,
        "Startup policy changed"
    );
    ensure!(
        header.keyslots.len() < 32 && private.keyslots.len() < 32,
        "No space for a new recovery key"
    );
    ensure!(
        account::verify_recovery(&owner.image(), phrase).is_err(),
        "Choose a new recovery key"
    );
    if !owner.trusted_startup && !owner.has_recovery()? {
        ensure!(
            header.keyslots.len() < 31 && private.keyslots.len() < 31,
            "Reserve room for password changes"
        );
    }
    paths::write_private(&pending, phrase.bytes())?;
    File::open(root)?.sync_all()?;
    resume(owner, root, credentials, &partition)
}

pub(in crate::disk::login) fn resume(
    owner: &Account,
    root: &Path,
    password: &DiskKeys,
    partition: &Path,
) -> Result<()> {
    let pending = root.join(".new-recovery");
    if !pending.try_exists()? {
        return Ok(());
    }
    owner.clear_ready()?;
    let raw = Secret::new(fs::read(&pending)?);
    if raw.is_empty() {
        ensure!(
            !owner.trusted_startup && !startup::required(&startup::metadata(partition)?)?,
            "Recovery required"
        );
        let before = account::verify_password(&owner.image(), &owner.id, &password.home)?;
        account::verify_password(partition, &owner.id, &password.machine)?;
        account::detach(partition, &owner.id, RECOVERY_FACTOR)?;
        keys::remove_tokens(&owner.image(), &before, crate::disk::unlock::luks::RECOVERY)?;
        if root.join(".machine-access").try_exists()? {
            fs::remove_file(root.join(".machine-access"))?;
        }
        fs::remove_file(pending)?;
        File::open(root)?.sync_all()?;
        return Ok(());
    }
    let phrase = keys::recovery_key(&raw)?;
    let next = activation::personal(owner, &phrase)?;
    let image = owner.image();
    recovery::replace_phrase(&image, &owner.id, &password.home, &phrase)?;
    if owner.trusted_startup {
        let current = owner.machine_key()?;
        recovery::replace_factor(
            partition,
            &owner.id,
            RECOVERY_FACTOR,
            Authority::PersonalRecovery(&current),
            &next.machine,
        )?;
    } else {
        recovery::replace_factor(
            partition,
            &owner.id,
            RECOVERY_FACTOR,
            Authority::Password(&password.machine),
            &next.machine,
        )?;
    }
    owner.remember_access(root, &phrase)?;
    devices::rotate(root, owner, password, partition)?;
    fs::remove_file(pending)?;
    File::open(root)?.sync_all()?;
    Ok(())
}

pub(in crate::disk::login) fn remove(owner: &Account, password: &Secret) -> Result<()> {
    ensure!(
        !luft_policy::Policy::load().encryption.needs_recovery(),
        luft_policy::MANAGED
    );
    ensure!(!owner.trusted_startup, "Trusted startup requires recovery");
    owner.confirm(password)?;
    let credentials = DiskKeys::password(&owner.id, password)?;
    let _lock = layout::wait_claim()?;
    ensure!(
        owner.active()? && !owner.changing().try_exists()? && owner.has_recovery()?,
        "Finish account changes first"
    );
    let partition = device()?;
    let mount = home::home(&owner.id).0;
    let root = Path::new(&mount);
    let pending = root.join(".new-recovery");
    ensure!(!pending.try_exists()?, "Finish recovery key change first");
    paths::write_private(&pending, b"")?;
    File::open(root)?.sync_all()?;
    resume(owner, root, &credentials, &partition)
}
