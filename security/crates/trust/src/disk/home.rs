mod space;
pub use space::share as share_space;
pub(super) use space::{fill, spare};

use std::fs::{self, File};
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::encryption;
use super::unlock::{account, startup};
use crate::paths;
use crate::system::host::blocks;
use crate::system::host::command::Tool;
use crate::system::host::uuid;
use crate::system::secrets::secret::Secret;

pub(super) const STATE: &str = "/run/trustd/machine";
pub(super) const MACHINE: &str = "luft-machine";

pub(super) fn create_locked(
    directory: &Path,
    id: &str,
    recovery: Option<&Secret>,
    password: &account::SlotKey,
) -> Result<()> {
    ensure!(uuid::is_uuid(id), "Invalid account identifier");
    let parent = directory.symlink_metadata()?;
    ensure!(
        parent.is_dir() && parent.uid() == 0 && parent.mode() & 0o077 == 0,
        "Home images need a private system directory"
    );
    let path = directory.join(format!("{id}.home"));
    let pending = directory.join(format!("{id}.partial"));
    ensure!(!path.try_exists()?, "Home already exists");
    let file = File::options()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&pending)?;
    let build = || -> Result<()> {
        file.set_len(space::Space::at(directory)?.size)?;
        if let Some(phrase) = recovery {
            encryption::initialize(&pending, phrase)?;
            account::enroll_locked(&pending, id, phrase, password)?;
        } else {
            account::initialize(&pending, id, password)?;
        }
        let mapping = format!("luft-home-{id}");
        account::unlock(&pending, id, &mapping, "", password)?;
        let formatted = Tool::new("mkfs.btrfs")
            .arg("--nodiscard")
            .arg(format!("/dev/mapper/{mapping}"))
            .status();
        Tool::new("cryptsetup")
            .arg("close")
            .arg(&mapping)
            .status()?;
        formatted?;
        file.sync_all()?;
        fs::hard_link(&pending, &path)?;
        Ok(())
    };
    let result = build();
    fs::remove_file(&pending)?;
    File::open(directory)?.sync_all()?;
    result
}

#[derive(Clone, Copy)]
pub(super) struct Credential<'a> {
    pub factor: &'a str,
    pub keys: &'a account::DiskKeys,
}

fn mount(
    device: &Path,
    account_id: &str,
    mapping: &str,
    target: &str,
    factor: &str,
    key: &Secret,
) -> Result<()> {
    mount_with(target, mapping, || {
        account::unlock(device, account_id, mapping, factor, key)
    })
}

fn mount_with(target: &str, mapping: &str, unlock: impl FnOnce() -> Result<()>) -> Result<()> {
    ensure!(blocks::mount_at(target).is_none(), "Volume already mounted");
    paths::ensure_private(target)?;
    unlock()?;
    let mounted = mount_mapping(target, mapping);
    if let Err(error) = mounted {
        Tool::new("cryptsetup").args(["close", mapping]).status()?;
        return Err(error);
    }
    Ok(())
}

fn mount_mapping(target: &str, mapping: &str) -> Result<()> {
    Tool::new("mount")
        .args(["-t", "btrfs", "-o", "nosuid,nodev"])
        .arg(format!("/dev/mapper/{mapping}"))
        .arg(target)
        .status()
}

pub(super) fn mount_prepared() -> Result<()> {
    paths::ensure_private(STATE)?;
    mount_mapping(STATE, MACHINE)
}

fn close(target: &str, mapping: &str) -> Result<()> {
    if blocks::mount_at(target).is_some() {
        Tool::new("umount").arg(target).status()?;
    }
    if Path::new("/dev/mapper").join(mapping).try_exists()? {
        Tool::new("cryptsetup").args(["close", mapping]).status()?;
    }
    Ok(())
}

pub(super) fn home(id: &str) -> (String, String) {
    (format!("/run/trustd/homes/{id}"), format!("luft-home-{id}"))
}

fn open_image(
    image: &Path,
    id: &str,
    mapping: &str,
    target: &str,
    credential: Credential<'_>,
    home_recovery: Option<&Secret>,
) -> Result<()> {
    let directory = image
        .parent()
        .context("Missing home directory")?
        .symlink_metadata()?;
    let file = image.symlink_metadata()?;
    ensure!(
        directory.is_dir()
            && directory.uid() == 0
            && directory.mode() & 0o077 == 0
            && file.is_file()
            && file.uid() == 0
            && file.mode() & 0o077 == 0,
        "Expected a private home image"
    );
    if let Some(phrase) = home_recovery {
        mount_with(target, mapping, || account::recover(image, mapping, phrase))
    } else {
        mount(
            image,
            id,
            mapping,
            target,
            credential.factor,
            &credential.keys.home,
        )
    }
}

pub fn open_session(device: &Path, id: &str, password: &Secret) -> Result<()> {
    ensure!(uuid::is_uuid(id), "Invalid account identifier");
    let keys = account::DiskKeys::password(id, password)?;
    let _lock = super::layout::wait_claim()?;
    with_home(
        device,
        id,
        Credential {
            factor: "",
            keys: &keys,
        },
        startup::required(&startup::metadata(device)?)?,
        None,
        None,
        |_| Ok(()),
    )
}

pub(super) fn machine_mounted(device: &Path) -> Result<bool> {
    let existing = blocks::mount_at(STATE);
    if let Some(mounted) = &existing {
        let name = blocks::kernel_name(&mounted.source).context("Missing machine volume")?;
        ensure!(
            blocks::dm_name(&name).as_deref() == Some(MACHINE)
                && blocks::slaves(&name)
                    == [blocks::kernel_name(device).context("Missing partition")?],
            "Different machine volume already mounted"
        );
    }
    Ok(existing.is_some())
}

pub(super) fn with_access<T>(
    device: &Path,
    access: &account::Access,
    action: impl FnOnce() -> Result<T>,
) -> Result<T> {
    with_access_until(device, access, |_| true, action)
}

/// Does something on the machine volume, and locks it again when it was locked before and the
/// result is `done` with it.
pub(super) fn with_access_until<T>(
    device: &Path,
    access: &account::Access,
    done: impl FnOnce(&T) -> bool,
    action: impl FnOnce() -> Result<T>,
) -> Result<T> {
    let existing = machine_mounted(device)?;
    let prepared = !existing && startup::ready(device)?;
    if prepared {
        mount_prepared()?;
    } else if !existing {
        mount_with(STATE, MACHINE, || access.open(device, MACHINE))?;
    }
    let result = action();
    if result.as_ref().is_ok_and(|value| !done(value)) {
        return result;
    }
    if prepared {
        Tool::new("umount").arg(STATE).status()?;
    } else if !existing {
        close(STATE, MACHINE)?;
    }
    result
}

/// Locks the machine volume again when nobody signed in after their password was right.
pub(super) fn release() -> Result<()> {
    let _lock = super::layout::wait_claim()?;
    if blocks::mounts_of(&Path::new("/dev/mapper").join(MACHINE)) == 1 {
        close(STATE, MACHINE)?;
    }
    Ok(())
}

pub(super) fn with_recovery<T>(
    device: &Path,
    recovery: &Secret,
    action: impl FnOnce() -> Result<T>,
) -> Result<T> {
    with_access(device, &account::Access::initial(device, recovery)?, action)
}

pub(super) fn with_home(
    device: &Path,
    id: &str,
    credential: Credential<'_>,
    trusted: bool,
    recovery: Option<&account::Access>,
    home_recovery: Option<&Secret>,
    publish: impl FnOnce(&str) -> Result<()>,
) -> Result<()> {
    let existing = machine_mounted(device)?;
    let prepared = !existing && trusted && startup::verified(device)?;
    if prepared {
        mount_prepared()?;
    } else if !existing {
        if trusted {
            let access = recovery.context("Enter your personal recovery key")?;
            mount_with(STATE, MACHINE, || access.open(device, MACHINE))?;
        } else {
            mount(
                device,
                id,
                MACHINE,
                STATE,
                credential.factor,
                &credential.keys.machine,
            )?;
        }
    }
    let (target, mapping) = home(id);
    let image = Path::new(STATE).join("homes").join(format!("{id}.home"));
    let opened =
        open_image(&image, id, &mapping, &target, credential, home_recovery).and_then(|()| {
            let result = publish(&target);
            if result.is_err() {
                close(&target, &mapping)?;
            }
            result
        });
    if opened.is_err() && !existing {
        if prepared {
            Tool::new("umount").arg(STATE).status()?;
        } else {
            close(STATE, MACHINE)?;
        }
    }
    opened
}

pub fn close_session(id: &str) -> Result<()> {
    ensure!(uuid::is_uuid(id), "Invalid account identifier");
    let _lock = super::layout::wait_claim()?;
    lock_home(id)
}

pub(super) fn lock_home(id: &str) -> Result<()> {
    let (target, mapping) = home(id);
    close(&target, &mapping)
}
