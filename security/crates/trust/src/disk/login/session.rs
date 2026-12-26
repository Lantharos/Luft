use std::fs::{self, File};
use std::os::unix::fs::MetadataExt;
use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_sign_in_wire::{self as wire, Session};

use super::account::{Account, DIRECTORY, PRIVATE, local, private_dir};
use super::credentials::{activation, devices, fingerprint, password, recovery};
use super::partition::device_fast;
use super::people::identity;
use super::requirements::{managed, policy};
use super::storage;
use crate::disk::unlock::{account, startup};
use crate::disk::{home, layout};
use crate::system::host::blocks;
use crate::system::secrets::secret::Secret;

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

pub(super) fn open_with(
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
            Some(seed) => account::DiskKeys::from_seed(&account.id, seed, "password"),
            None => account::DiskKeys::password(&account.id, material),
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
            None => account::DiskKeys::password(&account.id, material)?,
        }
    } else if factor == fingerprint::FACTOR {
        fingerprint::keys(&account, &partition)?
    } else {
        devices::derive(&account.id, factor, material)?
    };
    let credential = home::Credential {
        factor: if pending {
            account::RECOVERY_FACTOR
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
                storage::unbind(&account.target())?;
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
        storage::unbind(&account.target())?;
    }
    home::lock_home(&account.id)?;
    Ok(())
}
