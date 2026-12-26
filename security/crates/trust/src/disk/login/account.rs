use std::ffi::CString;
use std::fs;
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::mount::mount_bind;
use serde::{Deserialize, Serialize};

use super::partition::device;
use super::{boot, storage};
use crate::disk::home;
use crate::system::host::{blocks, uuid};

pub(in crate::disk) const DIRECTORY: &str = "/var/lib/luft-accounts";
pub(super) const PRIVATE: &str = "/run/trustd/machine/accounts";
pub(super) const PEOPLE: u32 = 1000;
const NOBODY: u32 = 65534;

#[derive(Clone, Serialize, Deserialize, PartialEq)]
pub(super) struct Account {
    pub(super) user: String,
    pub(super) uid: u32,
    pub(super) gid: u32,
    pub(super) id: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub(super) trusted_startup: bool,
}

pub(super) fn private_dir(path: &Path) -> Result<()> {
    let info = path.symlink_metadata()?;
    ensure!(
        info.is_dir() && info.uid() == 0 && info.mode() & 0o077 == 0,
        "Unsafe login directory"
    );
    Ok(())
}

/// Makes `path` an empty folder to mount a home on. Anything left there while it was locked is
/// set aside.
pub(super) fn mount_point(path: &Path) -> Result<()> {
    if private_dir(path).is_err() || fs::read_dir(path)?.next().is_some() {
        if path.symlink_metadata().is_ok() {
            boot::set_aside(path)?;
        }
        fs::DirBuilder::new().mode(0o000).create(path)?;
    }
    Ok(())
}

/// The numbers of a person's account.
pub(super) fn local(user: &str) -> Result<(u32, u32)> {
    let (uid, gid) = numbers(user)?;
    ensure!(
        uid >= PEOPLE && uid != NOBODY,
        "Expected a personal account"
    );
    Ok((uid, gid))
}

/// The numbers of any account with a home among people's.
pub(super) fn numbers(user: &str) -> Result<(u32, u32)> {
    ensure!(
        !user.is_empty()
            && !user.starts_with(['.', '-'])
            && user
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b)),
        "Invalid local account name"
    );
    let name = CString::new(user)?;
    let mut pwd = std::mem::MaybeUninit::<libc::passwd>::uninit();
    let mut buf = vec![0u8; 4096];
    let mut result = std::ptr::null_mut();
    let status = unsafe {
        libc::getpwnam_r(
            name.as_ptr(),
            pwd.as_mut_ptr(),
            buf.as_mut_ptr().cast(),
            buf.len(),
            &raw mut result,
        )
    };
    ensure!(status == 0 && !result.is_null(), "Unknown account");
    let entry = unsafe { pwd.assume_init() };
    let directory = unsafe { std::ffi::CStr::from_ptr(entry.pw_dir) }.to_str()?;
    ensure!(
        directory == format!("/home/{user}") || directory == format!("/var/home/{user}"),
        "Unexpected home directory"
    );
    Ok((entry.pw_uid, entry.pw_gid))
}

impl Account {
    pub(super) fn named(user: &str) -> Result<Self> {
        let account = Self::read(local(user)?.0)?;
        ensure!(account.user == user, "Different login name");
        Ok(account)
    }

    pub(super) fn machine(&self) -> Result<Option<PathBuf>> {
        if self.trusted_startup {
            Ok(None)
        } else {
            Ok(Some(device()?))
        }
    }

    pub(super) fn image(&self) -> PathBuf {
        Path::new(home::STATE)
            .join("homes")
            .join(format!("{}.home", self.id))
    }

    pub(super) fn read(uid: u32) -> Result<Self> {
        private_dir(Path::new(DIRECTORY))?;
        let entry: Self = serde_json::from_slice(&fs::read(format!("{DIRECTORY}/{uid}"))?)?;
        ensure!(
            entry.uid == uid && uuid::is_uuid(&entry.id) && local(&entry.user)? == (uid, entry.gid),
            "Account identity changed"
        );
        Ok(entry)
    }

    pub(super) fn target(&self) -> String {
        format!("/var/home/{}", self.user)
    }

    pub(super) fn active(&self) -> Result<bool> {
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

    pub(super) fn publish(&self, mount: &str) -> Result<()> {
        let source = format!("{mount}/home");
        self.check_owner(Path::new(&source))?;
        let target = self.target();
        mount_point(Path::new(&target))?;
        mount_bind(source.as_str(), target.as_str())?;
        if let Err(error) = storage::relabel(&[PathBuf::from(&target)]) {
            storage::unbind(&target)?;
            return Err(error);
        }
        Ok(())
    }
}
