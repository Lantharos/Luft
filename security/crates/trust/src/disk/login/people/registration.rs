use std::fs::{self, File};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, chown};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::fs::syncfs;

use super::identity;
use crate::disk::home;
use crate::disk::login::account::{Account, DIRECTORY, PRIVATE, local, private_dir};
use crate::disk::login::credentials::devices;
use crate::disk::login::partition::{MARKER, device};
use crate::disk::login::upgrade::import;
use crate::disk::moving::copy::{self, Progress};
use crate::disk::splash::Bar;
use crate::disk::unlock::{account, keys, luks, startup};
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

pub(in crate::disk::login) fn directory(path: &Path) -> Result<()> {
    if !path.try_exists()? {
        fs::DirBuilder::new().mode(0o700).create(path)?;
    }
    private_dir(path)
}

pub(in crate::disk::login) fn mark_system() -> Result<()> {
    let marker = Path::new(MARKER);
    if marker.try_exists()? {
        return private_dir(marker);
    }
    directory(marker)?;
    sync(marker)
}

impl Account {
    pub(in crate::disk::login) fn finish_recovery(
        &self,
        partition: &Path,
        before: &luks::Header,
        phrase: Option<&Secret>,
    ) -> Result<()> {
        if let Some(key) = phrase {
            self.access(partition, key)?;
        } else {
            ensure!(
                !self.trusted_startup && !before.has(luks::RECOVERY),
                "Recovery required"
            );
        }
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

    pub(in crate::disk::login) fn check_owner(&self, path: &Path) -> Result<()> {
        let info = path.symlink_metadata()?;
        ensure!(
            info.is_dir() && info.uid() == self.uid && path.canonicalize()? == path,
            "Unexpected home owner or location"
        );
        Ok(())
    }

    fn prepare_home(
        &self,
        root: &Path,
        from: &Path,
        import: bool,
        progress: &Progress,
    ) -> Result<()> {
        let pending = root.join(".incoming");
        let ready = root.join("home");
        if !ready.try_exists()? {
            if !pending.try_exists()? {
                directory(&pending)?;
            }
            ensure!(pending.symlink_metadata()?.is_dir(), "Invalid pending home");
            if import {
                self.check_owner(from)?;
                copy::import(from, &pending, progress)?;
                copy::verify::tree(from, &pending, progress)?;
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
            copy::check(from, &ready, progress)?;
        } else {
            ensure!(
                !from.try_exists()? && fs::read_dir(&ready)?.next().is_none(),
                "Home already contains files"
            );
        }
        self.check_owner(&ready)
    }

    fn publish_home(
        &self,
        root: &Path,
        old: &Path,
        import: bool,
        progress: &Progress,
    ) -> Result<()> {
        let private = PathBuf::from(format!("{PRIVATE}/{}", self.id));
        if private.try_exists()? {
            self.verify()?;
            if import && old.try_exists()? {
                self.check_owner(old)?;
                copy::check(old, &root.join("home"), progress)?;
            }
        } else {
            self.prepare_home(root, old, import, progress)?;
            sync(Path::new(home::STATE))?;
            identity::record()?;
            paths::write_private(&private, &serde_json::to_vec(self)?)?;
            sync(Path::new(PRIVATE))?;
        }
        self.verify()?;
        self.check_owner(&root.join("home"))?;
        if import {
            self.retire_home(root, old, progress)?;
        }
        Ok(())
    }

    fn retire_home(&self, root: &Path, old: &Path, progress: &Progress) -> Result<()> {
        let retired = self.retired(old);
        if old.try_exists()? {
            self.check_owner(old)?;
            ensure!(!retired.try_exists()?, "Previous home still being retired");
            fs::rename(old, &retired)?;
            sync(Path::new(home::STATE))?;
        }
        if retired.try_exists()? {
            self.check_owner(&retired)?;
            copy::removal::remove(&retired, progress)?;
            sync(Path::new(home::STATE))?;
        }
        copy::transfer::finish(root)?;
        sync(root)
    }

    fn retired(&self, old: &Path) -> PathBuf {
        old.with_file_name(format!(".retiring-{}", self.id))
    }
}

pub(in crate::disk::login) fn register_locked(
    user: &str,
    id: &str,
    import: bool,
    home_key: Option<&Secret>,
    password: &account::DiskKeys,
) -> Result<()> {
    ensure!(uuid::is_uuid(id), "Invalid account identifier");
    let (uid, gid) = local(user)?;
    let partition = device()?;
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
        account.access(&partition, home_key.context("Missing recovery key")?)?;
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
                && !account.retired(&old).try_exists()?
                && !root.join("home").try_exists()?
                && !root.join(".incoming").try_exists()?,
            "Home already in use"
        );
        paths::write_private(&intent, &requested)?;
        sync(root)?;
    }
    devices::prepare(root, &account, password, home_key)?;
    if import {
        let progress = Progress::default();
        let (moved, all) = import::moved(user)?;
        Bar::new("Moving homes").follow(
            || {
                progress
                    .percent()
                    .map(|percent| (moved * 100 + percent) / all)
            },
            || account.publish_home(root, &old, true, &progress),
        )?;
    } else {
        account.publish_home(root, &old, false, &Progress::default())?;
    }
    paths::write_private(&public, &record)?;
    sync(Path::new(DIRECTORY))?;
    fs::remove_file(intent)?;
    sync(root)
}
