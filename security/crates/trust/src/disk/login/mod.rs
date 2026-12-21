mod packages;
pub mod password;

use std::ffi::CString;
use std::fs::{self, File};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, chown};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};

use super::{home, layout};
use crate::paths;
use crate::system::host::{blocks, command::Tool, uuid};
use crate::system::secrets::secret::Secret;

const DIRECTORY: &str = "/sysroot/luft-accounts";
const PRIVATE: &str = "/run/trustd/machine/accounts";

#[derive(Serialize, Deserialize, PartialEq)]
struct Account {
    user: String,
    uid: u32,
    gid: u32,
    id: String,
}

fn private_dir(path: &Path) -> Result<()> {
    let info = path.symlink_metadata()?;
    ensure!(
        info.is_dir() && info.uid() == 0 && info.mode() & 0o077 == 0,
        "Unsafe login directory"
    );
    Ok(())
}

fn device() -> Result<PathBuf> {
    let system = blocks::mount_at("/sysroot").context("Missing system volume")?;
    let part = blocks::kernel_name(&system.source).context("Missing system partition")?;
    let disk = blocks::disk_of(&part).context("Missing system disk")?;
    let end = fs::read_to_string(format!("/sys/class/block/{part}/start"))?
        .trim()
        .parse::<u64>()?
        + blocks::size_bytes(&part) / 512;
    let next = blocks::partitions_of(&disk)
        .into_iter()
        .find(|name| {
            fs::read_to_string(format!("/sys/class/block/{name}/start"))
                .is_ok_and(|start| start.trim() == end.to_string())
        })
        .context("Missing adjacent state partition")?;
    Ok(blocks::device(&next))
}

fn local(user: &str) -> Result<(u32, u32)> {
    ensure!(
        !user.is_empty()
            && !user.starts_with(['.', '-'])
            && user
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b)),
        "Invalid local account name"
    );
    let name = CString::new(user)?;
    let entry = unsafe { libc::getpwnam(name.as_ptr()).as_ref() }.context("Unknown account")?;
    ensure!(
        entry.pw_uid >= 1000 && entry.pw_uid != 65534,
        "Expected a personal account"
    );
    let directory = unsafe { std::ffi::CStr::from_ptr(entry.pw_dir) }.to_str()?;
    ensure!(
        directory == format!("/home/{user}") || directory == format!("/var/home/{user}"),
        "Unexpected home directory"
    );
    Ok((entry.pw_uid, entry.pw_gid))
}

impl Account {
    fn read(uid: u32) -> Result<Self> {
        private_dir(Path::new(DIRECTORY))?;
        let entry: Self = serde_json::from_slice(&fs::read(format!("{DIRECTORY}/{uid}"))?)?;
        ensure!(
            entry.uid == uid && uuid::is_uuid(&entry.id) && local(&entry.user)? == (uid, entry.gid),
            "Account identity changed"
        );
        Ok(entry)
    }

    fn verify(&self) -> Result<()> {
        private_dir(Path::new(PRIVATE))?;
        let saved: Self = serde_json::from_slice(&fs::read(format!("{PRIVATE}/{}", self.id))?)?;
        ensure!(saved == *self, "Account does not own this home");
        Ok(())
    }

    fn target(&self) -> String {
        format!("/var/home/{}", self.user)
    }

    fn active(&self) -> Result<bool> {
        let Some(mount) = blocks::mount_at(&self.target()) else {
            return Ok(false);
        };
        let (path, name) = home::home(&self.id);
        let source = blocks::mount_at(&path).context("Missing private mount")?;
        let node = blocks::kernel_name(&source.source).context("Missing private volume")?;
        ensure!(
            mount.source == source.source
                && blocks::dm_name(&node).as_ref() == Some(&name)
                && fs::metadata(self.target())?.ino()
                    == fs::metadata(format!("{path}/home"))?.ino(),
            "Unexpected home mount"
        );
        self.verify()?;
        Ok(true)
    }

    fn publish(&self, mount: &str) -> Result<()> {
        let source = format!("{mount}/home");
        let info = fs::symlink_metadata(&source)?;
        ensure!(
            info.is_dir() && info.uid() == self.uid && info.gid() == self.gid,
            "Unexpected home owner"
        );
        let target = self.target();
        if !Path::new(&target).try_exists()? {
            fs::DirBuilder::new().mode(0o000).create(&target)?;
        }
        private_dir(Path::new(&target))?;
        ensure!(fs::read_dir(&target)?.next().is_none(), "Home is not empty");
        Tool::new("mount")
            .arg("--bind")
            .arg(source)
            .arg(target)
            .status()
    }
}

pub fn register(user: &str, id: &str) -> Result<()> {
    ensure!(uuid::is_uuid(id), "Invalid account identifier");
    let _lock = layout::claim()?;
    let (uid, gid) = local(user)?;
    let (mount, name) = home::home(id);
    let volume = blocks::mount_at(&mount).context("Open the new private home first")?;
    let node = blocks::kernel_name(&volume.source).context("Missing private volume")?;
    ensure!(
        blocks::dm_name(&node).as_ref() == Some(&name) && blocks::mount_at(home::STATE).is_some(),
        "Unexpected storage"
    );
    let record = serde_json::to_vec(&Account {
        user: user.into(),
        uid,
        gid,
        id: id.into(),
    })?;
    for parent in [DIRECTORY, PRIVATE] {
        if !Path::new(parent).try_exists()? {
            fs::DirBuilder::new().mode(0o700).create(parent)?;
        }
        private_dir(Path::new(parent))?;
    }
    let public = PathBuf::from(format!("{DIRECTORY}/{uid}"));
    let private = PathBuf::from(format!("{PRIVATE}/{id}"));
    ensure!(
        !public.try_exists()? && !private.try_exists()?,
        "Already registered"
    );
    let directory = format!("{mount}/home");
    fs::DirBuilder::new().mode(0o700).create(&directory)?;
    chown(&directory, Some(uid), Some(gid))?;
    File::open(&directory)?.sync_all()?;
    File::open(mount)?.sync_all()?;
    paths::write_private(&private, &record)?;
    File::open(PRIVATE)?.sync_all()?;
    paths::write_private(&public, &record)?;
    File::open(DIRECTORY)?.sync_all()?;
    Ok(())
}

pub fn open(user: &str, password: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let account = Account::read(local(user)?.0)?;
    ensure!(account.user == user, "Different login name");
    if account.active()? {
        return Ok(());
    }
    ensure!(
        !password.is_empty(),
        "A password is required to unlock your home"
    );
    home::with_home(&device()?, &account.id, password, |mount| {
        account.verify()?;
        password::reconcile(&account, password)?;
        account.publish(mount)?;
        if let Err(error) = packages::attach_storage() {
            Tool::new("umount").arg(account.target()).status()?;
            return Err(error);
        }
        Ok(())
    })?;
    if let Err(error) = packages::activate() {
        Tool::new("umount").arg(account.target()).status()?;
        home::lock_home(&account.id)?;
        return Err(error);
    }
    Ok(())
}

pub fn close(uid: u32) -> Result<()> {
    if !Path::new(&format!("{DIRECTORY}/{uid}")).try_exists()?
        || Path::new(&format!("/run/user/{uid}")).try_exists()?
    {
        return Ok(());
    }
    let _lock = layout::claim()?;
    let lease = File::create(format!("/run/trustd/login-{uid}"))?;
    match lease.try_lock() {
        Ok(()) => (),
        Err(std::fs::TryLockError::WouldBlock) => return Ok(()),
        Err(error) => return Err(error.into()),
    }
    let account = Account::read(uid)?;
    if account.active()? {
        Tool::new("umount").arg(account.target()).status()?;
        home::lock_home(&account.id)?;
    }
    Ok(())
}
