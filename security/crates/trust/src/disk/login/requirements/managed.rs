use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_policy::{MANAGED, Policy};
use luft_sign_in_wire::{Admission, Secret as Grant};

use super::policy;
use crate::disk::login::account::{Account, PRIVATE};
use crate::disk::login::credentials::recovery;
use crate::disk::login::partition::{device, device_fast};
use crate::disk::unlock::{
    account::{Access, DiskKeys},
    keys, startup,
};
use crate::disk::{home, layout};
use crate::system::secrets::secret::Secret;

pub(in crate::disk::login) fn check(owner: &Account) -> Result<()> {
    let rules = Policy::load().encryption;
    if !rules.needs_recovery() {
        return Ok(());
    }
    let header = startup::metadata(&device_fast()?)?;
    ensure!(
        owner.has_recovery()? && policy::has_slot(&header, &owner.id),
        MANAGED
    );
    if rules.trusted_startup_required {
        ensure!(
            owner.trusted_startup && startup::required(&header)?,
            MANAGED
        );
    }
    Ok(())
}

fn create(owner: &Account, partition: &Path, password: &DiskKeys, phrase: &Secret) -> Result<()> {
    ensure!(
        !owner.changing().try_exists()?,
        "Finish changing your password first"
    );
    if owner.active()? {
        return recovery::install(owner, password, phrase);
    }
    home::with_home(
        partition,
        &owner.id,
        home::Credential {
            factor: "",
            keys: password,
        },
        false,
        None,
        None,
        |_| recovery::install(owner, password, phrase),
    )?;
    home::lock_home(&owner.id)
}

pub(in crate::disk::login) fn configure(
    user: &str,
    password: &Grant,
    derived: Option<&Grant>,
    phrase: Option<&Grant>,
) -> Result<Admission> {
    configure_with(
        user,
        password,
        derived,
        phrase,
        || keys::tpm_unavailable_reason().is_none(),
        startup::enroll,
    )
}

pub(in crate::disk::login) fn configure_with(
    user: &str,
    password: &Grant,
    derived: Option<&Grant>,
    phrase: Option<&Grant>,
    available: impl FnOnce() -> bool,
    enroll: impl FnOnce(&Path, &Access) -> Result<()>,
) -> Result<Admission> {
    let rules = Policy::load().encryption;
    if !rules.needs_recovery() {
        return Ok(Admission::Ready);
    }
    let owner = Account::named(user)?;
    let password = Secret::new(password.expose().to_vec());
    let credentials = match derived {
        Some(seed) => {
            DiskKeys::from_seed(&owner.id, &Secret::new(seed.expose().to_vec()), "password")?
        }
        None => DiskKeys::password(&owner.id, &password)?,
    };
    let _lock = layout::wait_claim()?;
    let partition = device()?;
    let access = Access::password(&partition, &owner.id, &credentials.machine)?
        .context("Confirm your password")?;
    home::with_access(&partition, &access, || {
        owner.verify()?;
        ensure!(
            owner.verify_password(&password)? && !owner.trusted_startup,
            "Account changed"
        );
        let phrase = phrase.map(|value| Secret::new(value.expose().to_vec()));
        if !owner.has_recovery()? || !policy::has_slot(&startup::metadata(&partition)?, &owner.id) {
            let Some(key) = &phrase else {
                return Ok(Admission::CreateRecovery);
            };
            create(&owner, &partition, &credentials, &keys::recovery_key(key)?)?;
        }
        if !rules.trusted_startup_required {
            return Ok(Admission::Ready);
        }
        for person in policy::accounts()? {
            if !person.has_recovery()? || person.pending(PRIVATE)? {
                return Ok(Admission::OtherAccounts);
            }
        }
        if !owner.administrator()? {
            return Ok(Admission::Administrator);
        }
        if !available() {
            return Ok(Admission::StartupUnavailable);
        }
        let Some(phrase) = phrase else {
            return Ok(Admission::ConfirmRecovery);
        };
        if owner.access(&partition, &phrase).is_err() {
            return Ok(Admission::Denied);
        }
        let verified = policy::begin(owner, &partition, &phrase)?;
        enroll(&partition, &verified)?;
        policy::resume(&partition)?;
        Ok(Admission::Machine)
    })
}
