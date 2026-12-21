use std::fs::{self, File};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, chown};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::fs::syncfs;

use super::{Account, DIRECTORY, PRIVATE, home, layout, local, private_dir, startup};
use crate::disk::moving::copy;
use crate::disk::unlock::{account, keys, luks};
use crate::paths;
use crate::system::host::{blocks, uuid};
use crate::system::secrets::secret::Secret;

fn sync(path: &Path) -> Result<()> {
    syncfs(File::open(path)?)?;
    Ok(())
}

fn volume(mount: &str, name: &str, uuid: String) -> Result<()> {
    let volume = blocks::mount_at(mount).context("Open the private volume first")?;
    let node = blocks::kernel_name(&volume.source).context("Missing private volume")?;
    ensure!(
        blocks::dm_name(&node).as_deref() == Some(name)
            && volume.fstype == "btrfs"
            && volume.subvolume == "/",
        "Unexpected private volume"
    );
    let expected = format!("CRYPT-LUKS2-{}-{name}", uuid.replace('-', ""));
    ensure!(
        blocks::dm_uuid(&node).as_ref() == Some(&expected),
        "Different volume mounted"
    );
    Ok(())
}

pub(super) fn directory(path: &Path) -> Result<()> {
    if !path.try_exists()? {
        fs::DirBuilder::new().mode(0o700).create(path)?;
    }
    private_dir(path)
}

pub(super) fn mark_system() -> Result<()> {
    let marker = Path::new(super::MARKER);
    if marker.try_exists()? {
        return private_dir(marker);
    }
    directory(marker)?;
    sync(marker)
}

impl Account {
    pub(super) fn finish_recovery(
        &self,
        partition: &Path,
        before: &luks::Header,
        phrase: &Secret,
    ) -> Result<()> {
        self.access(partition, phrase)?;
        if before.has(luks::RECOVERY) {
            let current = startup::metadata(partition)?;
            let slots = current.slots_of(luks::RECOVERY);
            ensure!(
                current.uuid == before.uuid
                    && slots.len() <= 1
                    && slots == before.slots_of(luks::RECOVERY),
                "Recovery slots changed during enrollment"
            );
            keys::remove_tokens(partition, &current, luks::RECOVERY)?;
        }
        ensure!(
            startup::required(&startup::metadata(partition)?)? == self.trusted_startup,
            "Startup policy changed during enrollment"
        );
        Ok(())
    }

    pub(super) fn check_owner(&self, path: &Path) -> Result<()> {
        let info = path.symlink_metadata()?;
        ensure!(
            info.is_dir()
                && info.uid() == self.uid
                && info.gid() == self.gid
                && path.canonicalize()? == path,
            "Unexpected home owner or location"
        );
        Ok(())
    }

    fn prepare_home(&self, root: &Path, from: &Path, import: bool) -> Result<()> {
        let pending = root.join(".incoming");
        let ready = root.join("home");
        if !ready.try_exists()? {
            if !pending.try_exists()? {
                directory(&pending)?;
            }
            ensure!(pending.symlink_metadata()?.is_dir(), "Invalid pending home");
            if import {
                self.check_owner(from)?;
                copy::import(from, &pending)?;
                copy::verify::tree(from, &pending)?;
            } else {
                ensure!(
                    !from.try_exists()? && fs::read_dir(&pending)?.next().is_none(),
                    "Existing home requires import"
                );
                chown(&pending, Some(self.uid), Some(self.gid))?;
            }
            fs::rename(&pending, &ready)?;
            sync(root)?;
        } else if import {
            self.check_owner(from)?;
            copy::verify::tree(from, &ready)?;
        } else {
            ensure!(
                !from.try_exists()? && fs::read_dir(&ready)?.next().is_none(),
                "Home already contains files"
            );
        }
        self.check_owner(&ready)
    }
}

pub fn register(user: &str, id: &str, home_key: &Secret, password: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let partition = super::device()?;
    let before = startup::metadata(&partition)?;
    if !before.slots_of(luks::RECOVERY).is_empty() {
        account::verify_recovery(&partition, home_key)?;
    }
    register_locked(
        user,
        id,
        false,
        home_key,
        &account::DiskKeys::password(id, password)?,
    )?;
    Account::named(user)?.finish_recovery(&partition, &before, home_key)
}

pub(super) fn register_locked(
    user: &str,
    id: &str,
    import: bool,
    home_key: &Secret,
    password: &account::DiskKeys,
) -> Result<()> {
    ensure!(uuid::is_uuid(id), "Invalid account identifier");
    let (uid, gid) = local(user)?;
    let partition = super::device()?;
    let metadata = startup::metadata(&partition)?;
    let account = Account {
        trusted_startup: startup::required(&metadata)?,
        user: user.into(),
        uid,
        gid,
        id: id.into(),
    };
    let (mount, name) = home::home(id);
    if account.trusted_startup {
        account.access(&partition, home_key)?;
    } else {
        account::verify_password(&partition, id, &password.machine)?;
    }
    volume(home::STATE, home::MACHINE, metadata.uuid)?;
    volume(
        &mount,
        &name,
        account::verify_registration(&account.image(), id, &password.home, home_key)?,
    )?;
    let root = Path::new(&mount);
    let public = PathBuf::from(format!("{DIRECTORY}/{uid}"));
    let private = PathBuf::from(format!("{PRIVATE}/{id}"));
    let old = Path::new(home::STATE)
        .join("state/os/default/var/home")
        .join(user);
    let record = serde_json::to_vec(&account)?;
    directory(Path::new(PRIVATE))?;
    mark_system()?;
    directory(Path::new(DIRECTORY))?;
    ensure!(
        !public.try_exists()?
            && !Path::new(&format!("/run/user/{uid}")).try_exists()?
            && blocks::mount_at(&account.target()).is_none(),
        "Account already active"
    );
    let intent = root.join(".registration");
    let requested = serde_json::to_vec(&(&account, import))?;
    let retired = old.with_file_name(format!(".retiring-{id}"));
    if intent.try_exists()? {
        ensure!(
            fs::read(&intent)? == requested,
            "Different registration in progress"
        );
    } else {
        if import {
            account.check_owner(&old)?;
        } else {
            ensure!(!old.try_exists()?, "Existing home requires import");
        }
        ensure!(
            !private.try_exists()?
                && !retired.try_exists()?
                && !root.join("home").try_exists()?
                && !root.join(".incoming").try_exists()?,
            "Home already in use"
        );
        paths::write_private(&intent, &requested)?;
        sync(root)?;
    }
    super::devices::prepare(root, &account, password, &keys::recovery_key(home_key)?)?;
    if private.try_exists()? {
        account.verify()?;
        if import && old.try_exists()? {
            account.check_owner(&old)?;
            copy::verify::tree(&old, &root.join("home"))?;
        }
    } else {
        account.prepare_home(root, &old, import)?;
        sync(Path::new(home::STATE))?;
        paths::write_private(&private, &account.identity()?)?;
        sync(Path::new(PRIVATE))?;
    }
    account.verify()?;
    account.check_owner(&root.join("home"))?;
    if import {
        if old.try_exists()? {
            account.check_owner(&old)?;
            ensure!(!retired.try_exists()?, "Previous home still being retired");
            fs::rename(&old, &retired)?;
            sync(Path::new(home::STATE))?;
        }
        if retired.try_exists()? {
            account.check_owner(&retired)?;
            fs::remove_dir_all(&retired)?;
            sync(Path::new(home::STATE))?;
        }
        copy::transfer::finish(root)?;
        sync(root)?;
    }
    paths::write_private(&public, &record)?;
    sync(Path::new(DIRECTORY))?;
    fs::remove_file(intent)?;
    sync(root)
}
