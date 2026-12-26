mod activation;
pub(super) use activation::volume_key;
pub mod boot;
pub mod devices;
mod fingerprint;
mod identity;
mod import;
mod managed;
mod policy;
pub use identity::follow as keep_accounts;
pub use import::import_accounts;
pub(crate) use policy::recovery_users;
pub mod manage;
mod provision;
mod storage;
pub use provision::{initialize_machine, provision, require_trusted_startup};
pub use storage::open_for_kiosk;
pub mod password;
pub mod recovery;
mod registration;
mod retirement;
pub use retirement::{Kept, kept, retire};
pub mod transition;
pub mod upgrade;

use std::ffi::CString;
use std::fs::{self, File};
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use luft_meet::resize::{ROOT_TYPE, STATE_TYPE};
use luft_sign_in_wire::{self as wire, Session};
use rustix::mount::{UnmountFlags, mount_bind, unmount};
use serde::{Deserialize, Serialize};

use super::{home, layout, unlock::startup};
use crate::system::host::{blocks, command::Tool, uuid};
use crate::system::secrets::secret::Secret;

const MARKER: &str = "/sysroot/luft-accounts";
const DIRECTORY: &str = "/var/lib/luft-accounts";
const PRIVATE: &str = "/run/trustd/machine/accounts";

#[derive(Clone, Serialize, Deserialize, PartialEq)]
struct Account {
    user: String,
    uid: u32,
    gid: u32,
    id: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    trusted_startup: bool,
}

fn private_dir(path: &Path) -> Result<()> {
    let info = path.symlink_metadata()?;
    ensure!(
        info.is_dir() && info.uid() == 0 && info.mode() & 0o077 == 0,
        "Unsafe login directory"
    );
    Ok(())
}

fn unbind(target: &str) -> Result<()> {
    unmount(target, UnmountFlags::empty()).with_context(|| format!("Could not unmount {target}"))
}

fn relabel(paths: &[PathBuf]) -> Result<()> {
    if !paths.is_empty() && Path::new("/sys/fs/selinux/enforce").exists() {
        Tool::new("restorecon").arg("-F").args(paths).status()?;
    }
    Ok(())
}

pub(crate) fn installed() -> bool {
    Path::new(MARKER).exists()
}

pub(crate) use storage::{host_secret, stored};

pub(super) fn device() -> Result<PathBuf> {
    let system = blocks::mount_at("/sysroot").context("Missing system volume")?;
    adjacent(&system.source)
}

pub(crate) fn device_fast() -> Result<PathBuf> {
    let system = blocks::mount_at("/sysroot").context("Missing system volume")?;
    adjacent_with(&system.source, false)
}

pub fn prepare_startup() -> Result<()> {
    let root = ["/sysroot/sysroot", "/sysroot"]
        .into_iter()
        .find_map(|mount| {
            blocks::mount_at(mount).filter(|volume| volume.source.starts_with("/dev"))
        })
        .context("Missing system volume")?;
    let partition = adjacent(&root.source)?;
    startup::prepare(&partition)?;
    if let Err(error) = fingerprint::prepare(&partition) {
        eprintln!("Fingerprint startup unavailable: {error:#}");
    }
    Ok(())
}

fn check_type(device: &Path, expected: &str) -> Result<()> {
    let kind = Tool::new("blkid")
        .args([
            "--probe",
            "--output",
            "value",
            "--match-tag",
            "PART_ENTRY_TYPE",
        ])
        .arg(device)
        .output()?;
    ensure!(
        kind.trim().eq_ignore_ascii_case(expected),
        "Unexpected partition type for {}",
        device.display()
    );
    Ok(())
}

fn adjacent(system: &Path) -> Result<PathBuf> {
    adjacent_with(system, true)
}

fn adjacent_with(system: &Path, probe: bool) -> Result<PathBuf> {
    let part = blocks::kernel_name(system).context("Missing system partition")?;
    let disk = blocks::disk_of(&part).context("Missing system disk")?;
    let check = |dev: &Path, name: &str, expected: &str| -> Result<()> {
        if !probe
            && let Some(kind) = blocks::partition_type(name)
            && kind.eq_ignore_ascii_case(expected)
        {
            return Ok(());
        }
        check_type(dev, expected)
    };
    check(system, &part, ROOT_TYPE)?;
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
    let state = blocks::device(&next);
    check(&state, &next, STATE_TYPE)?;
    Ok(state)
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
    fn named(user: &str) -> Result<Self> {
        let account = Self::read(local(user)?.0)?;
        ensure!(account.user == user, "Different login name");
        Ok(account)
    }

    fn machine(&self) -> Result<Option<PathBuf>> {
        if self.trusted_startup {
            Ok(None)
        } else {
            Ok(Some(device()?))
        }
    }

    fn image(&self) -> PathBuf {
        Path::new(home::STATE)
            .join("homes")
            .join(format!("{}.home", self.id))
    }

    fn read(uid: u32) -> Result<Self> {
        private_dir(Path::new(DIRECTORY))?;
        let entry: Self = serde_json::from_slice(&fs::read(format!("{DIRECTORY}/{uid}"))?)?;
        ensure!(
            entry.uid == uid && uuid::is_uuid(&entry.id) && local(&entry.user)? == (uid, entry.gid),
            "Account identity changed"
        );
        Ok(entry)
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

    /// An empty folder to mount the home on. Anything left there while it was locked is set aside.
    fn mount_point(&self) -> Result<String> {
        let target = self.target();
        let path = Path::new(&target);
        if private_dir(path).is_err() || fs::read_dir(path)?.next().is_some() {
            if path.symlink_metadata().is_ok() {
                boot::set_aside(path)?;
            }
            fs::DirBuilder::new().mode(0o000).create(path)?;
        }
        Ok(target)
    }

    fn publish(&self, mount: &str) -> Result<()> {
        let source = format!("{mount}/home");
        self.check_owner(Path::new(&source))?;
        let target = self.mount_point()?;
        mount_bind(source.as_str(), target.as_str())?;
        if let Err(error) = relabel(&[PathBuf::from(&target)]) {
            unbind(&target)?;
            return Err(error);
        }
        Ok(())
    }
}

pub fn serve() -> Result<()> {
    match wire::read(&mut std::io::stdin().lock())? {
        Session::Password {
            user,
            password,
            recovery,
            remote,
        } => {
            let answer = password::authenticate(
                &user,
                &Secret::new(password.expose().to_vec()),
                recovery
                    .map(|value| Secret::new(value.expose().to_vec()))
                    .as_ref(),
                remote,
            )?;
            wire::write(&mut std::io::stdout().lock(), &answer)?;
            return Ok(());
        }
        Session::Configure {
            user,
            password,
            derived,
            phrase,
        } => {
            let reply = managed::configure(&user, &password, derived.as_ref(), phrase.as_ref())?;
            wire::write(&mut std::io::stdout().lock(), &reply)?;
            return Ok(());
        }
        Session::Startup { user, recovery } => {
            let Ok(account) = Account::named(&user) else {
                let admission = if recovery.is_some() {
                    wire::Admission::Denied
                } else {
                    wire::Admission::Ready
                };
                wire::write(&mut std::io::stdout().lock(), &admission)?;
                return Ok(());
            };
            if let Err(error) = fingerprint::connect(&account) {
                eprintln!("Fingerprint reader unavailable: {error:#}");
            }
            let key = recovery.map(|secret| Secret::new(secret.expose().to_vec()));
            wire::write(
                &mut std::io::stdout().lock(),
                &account.admission(key.as_ref())?,
            )?;
            return Ok(());
        }
        Session::Open {
            uid,
            user,
            authenticator,
            credential,
            derived,
            recovery,
        } => {
            ensure!(local(&user)?.0 == uid, "Different sign-in account");
            let key = Secret::new(credential.expose().to_vec());
            drop(credential);
            let recovery = recovery.map(|v| Secret::new(v.expose().to_vec()));
            let opened = open_with(
                &user,
                authenticator.as_deref().unwrap_or_default(),
                &key,
                recovery.as_ref(),
                derived.map(|v| Secret::new(v.expose().to_vec())).as_ref(),
                None,
            );
            if let Err(error) = opened {
                let failed = wire::Admission::Failed(error.to_string());
                wire::write(&mut std::io::stdout().lock(), &failed)?;
                return Err(error);
            }
        }
        Session::Close { uid } => close(uid)?,
        Session::Release => home::lock_unused()?,
    }
    wire::write(&mut std::io::stdout().lock(), &wire::Admission::Ready)?;
    Ok(())
}

pub fn open(user: &str, password: &Secret) -> Result<()> {
    open_with(user, "", password, None, None, None)
}

pub(crate) fn populate(user: &str, password: &Secret, new_id: &str) -> Result<()> {
    open_with(user, "", password, None, None, Some(new_id))
}

fn open_with(
    user: &str,
    factor: &str,
    material: &Secret,
    recovery: Option<&Secret>,
    derived: Option<&Secret>,
    new_id: Option<&str>,
) -> Result<()> {
    let account = Account::named(user)?;
    ensure!(
        (factor == fingerprint::FACTOR) == material.is_empty(),
        "A credential is required to unlock your home"
    );
    let pending = account.pending(DIRECTORY)?;
    ensure!(
        recovery.is_none() || ((account.trusted_startup || pending) && factor.is_empty()),
        "Recovery requires an account password"
    );
    let pre_id = account.id.clone();
    let precomputed = (!pending && factor.is_empty())
        .then(|| match derived {
            Some(seed) => {
                super::unlock::account::DiskKeys::from_seed(&account.id, seed, "password")
            }
            None => super::unlock::account::DiskKeys::password(&account.id, material),
        })
        .transpose()?;
    let _lock = layout::wait_claim()?;
    let account = Account::named(user)?;
    if account.active()? {
        return managed::check(&account);
    }
    let partition = device_fast()?;
    if account.trusted_startup && recovery.is_none() {
        ensure!(
            startup::verified(&partition)?,
            "Enter your personal recovery key"
        );
    }
    let pending = account.pending(DIRECTORY)?;
    let keys = if pending {
        ensure!(
            factor.is_empty() && !account.trusted_startup,
            "Activate this account with a password"
        );
        activation::personal(
            &account,
            recovery.context("Enter your personal recovery key")?,
        )?
    } else if factor.is_empty() {
        match precomputed.filter(|_| account.id == pre_id) {
            Some(keys) => keys,
            None => super::unlock::account::DiskKeys::password(&account.id, material)?,
        }
    } else if factor == fingerprint::FACTOR {
        fingerprint::keys(&account, &partition)?
    } else {
        devices::derive(&account.id, factor, material)?
    };
    let credential = home::Credential {
        factor: if pending {
            super::unlock::account::RECOVERY_FACTOR
        } else {
            factor
        },
        keys: &keys,
    };
    let access = recovery
        .filter(|_| account.trusted_startup)
        .map(|phrase| account.access(&partition, phrase))
        .transpose()?;
    let home_recovery = pending.then_some(recovery).flatten();
    home::with_home(
        &partition,
        &account.id,
        credential,
        account.trusted_startup,
        access.as_ref(),
        home_recovery,
        |mount| {
            ensure!(!identity::settle()?, "Accounts restored; sign in again");
            account.verify()?;
            ensure!(
                factor.is_empty() || !account.changing().try_exists()?,
                "Finish changing your password first"
            );
            devices::reconcile(&account, Path::new(mount), factor)?;
            if pending {
                ensure!(account.pending(PRIVATE)?, "Unexpected account activation");
                password::activate(
                    &account,
                    &partition,
                    &keys,
                    recovery.context("Enter your personal recovery key")?,
                    material,
                )?;
                account.complete_activation()?;
            } else if factor.is_empty() {
                password::reconcile(&account, &keys, &partition)?;
                recovery::resume(&account, Path::new(mount), &keys, &partition)?;
                devices::finish_rotation(Path::new(mount), &account, &keys, &partition)?;
                if account.pending(PRIVATE)? {
                    account.complete_activation()?;
                }
            }
            if let Some(id) = new_id {
                ensure!(id == account.id, "Different installation account");
            } else {
                managed::check(&account)?;
            }
            if let Err(error) = policy::notify(&account) {
                eprintln!("Could not deliver recovery reminder: {error}");
            }
            if account.trusted_startup
                && let Err(error) = account.keep_startup_key()
            {
                eprintln!("The TPM's keys can't follow a change to Secure Boot: {error:#}");
            }
            account.publish(mount)?;
            if let Err(error) = storage::attach_storage() {
                unbind(&account.target())?;
                return Err(error);
            }
            Ok(())
        },
    )?;
    storage::activate();
    Ok(())
}

pub fn close(uid: u32) -> Result<()> {
    if !Path::new(&format!("{DIRECTORY}/{uid}")).try_exists()?
        || Path::new(&format!("/run/user/{uid}")).try_exists()?
    {
        return Ok(());
    }
    let _lock = layout::wait_claim()?;
    let path = wire::lease(uid);
    let lease = if Path::new(&path).try_exists()? {
        private_dir(Path::new(wire::LEASES))?;
        let info = fs::symlink_metadata(&path)?;
        ensure!(
            info.is_file() && info.uid() == 0 && info.mode() & 0o077 == 0,
            "Unsafe login lease"
        );
        Some(File::open(&path)?)
    } else {
        None
    };
    if let Some(lease) = &lease {
        match lease.try_lock() {
            Ok(()) => (),
            Err(std::fs::TryLockError::WouldBlock) => return Ok(()),
            Err(error) => return Err(error.into()),
        }
    }
    let account = Account::read(uid)?;
    if blocks::mount_at(&account.target()).is_some() {
        unbind(&account.target())?;
    }
    home::lock_home(&account.id)?;
    Ok(())
}
