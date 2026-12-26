mod attempts;
mod verifier;
pub(in crate::disk::login) use attempts::authenticate;

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};

use super::{activation, devices, recovery};
use crate::disk::login::account::{Account, PRIVATE};
use crate::disk::login::partition::device;
use crate::disk::unlock::account::{self, Authority, DiskKeys, Reservation};
use crate::disk::unlock::{keys, startup};
use crate::disk::{home, layout};
use crate::paths;
use crate::system::host::blocks;
use crate::system::secrets::secret::Secret;

#[derive(serde::Serialize, serde::Deserialize)]
struct Pending {
    machine: Option<Reservation>,
    home: Reservation,
}

impl Account {
    pub(in crate::disk::login) fn changing(&self) -> PathBuf {
        Path::new(PRIVATE).join(format!("{}.changing", self.id))
    }

    fn complete(&self) -> Result<()> {
        self.verify()?;
        fs::remove_file(self.changing())?;
        File::open(PRIVATE)?.sync_all()?;
        Ok(())
    }
}

pub(in crate::disk::login) fn reconcile(
    account: &Account,
    password: &DiskKeys,
    partition: &Path,
) -> Result<()> {
    finish_pending(
        account,
        partition,
        Authority::Password(&password.machine),
        Authority::Password(&password.home),
    )
}

fn finish_pending(
    account: &Account,
    partition: &Path,
    machine: Authority<'_>,
    home: Authority<'_>,
) -> Result<()> {
    if account.changing().try_exists()? {
        let pending: Pending = serde_json::from_slice(&fs::read(account.changing())?)?;
        pending
            .home
            .reconcile(&account.image(), &account.id, home)?;
        if let Some(reservation) = pending.machine {
            reservation.reconcile(partition, &account.id, machine)?;
        }
        account.complete()?;
    }
    Ok(())
}

fn number(input: &mut impl Read) -> Result<u32> {
    let mut word = [0; 4];
    input.read_exact(&mut word)?;
    Ok(u32::from_be_bytes(word))
}

fn secret(input: &mut impl Read) -> Result<Secret> {
    let length = number(input)?;
    ensure!((1..=1024).contains(&length), "Invalid password length");
    let mut bytes = Vec::with_capacity(length as usize);
    input.take(u64::from(length)).read_to_end(&mut bytes)?;
    let secret = Secret::new(bytes);
    ensure!(
        secret.bytes().len() == length as usize && !secret.text().contains(['\n', '\r', '\0']),
        "Invalid password"
    );
    Ok(secret)
}

fn confirm() -> Result<bool> {
    let mut output = std::io::stdout().lock();
    output.write_all(b"R")?;
    output.flush()?;
    let mut result = [0];
    std::io::stdin()
        .read_exact(&mut result)
        .context("Password change interrupted")?;
    ensure!(
        matches!(result[0], b'Y' | b'N'),
        "Unexpected password change result"
    );
    Ok(result[0] == b'Y')
}

pub fn serve() -> Result<()> {
    let mut input = std::io::stdin().lock();
    let mut operation = [0];
    input.read_exact(&mut operation)?;
    let uid = number(&mut input)?;
    match operation[0] {
        b'A' | b'R' => return devices::change(uid, operation[0] == b'A', &mut input),
        b'P' => (),
        _ => anyhow::bail!("Unexpected credential operation"),
    }
    let current = secret(&mut input)?;
    let new = secret(&mut input)?;
    drop(input);
    account::check_password(&new)?;
    let user = Account::read(uid)?;
    let current = DiskKeys::password(&user.id, &current)?;
    let verifier = verifier::generate(&new)?;
    let new = DiskKeys::password(&user.id, &new)?;
    let _lock = layout::wait_claim()?;
    let user = Account::read(uid)?;
    ensure!(user.active()?, "Sign in before changing the password");
    user.verify()?;
    let mount = home::home(&user.id).0;
    let root = Path::new(&mount);
    let partition = device()?;
    devices::reconcile(&user, root, "")?;
    recovery::resume(&user, root, &current, &partition)?;
    devices::finish_rotation(root, &user, &current, &partition)?;
    let changed = replace(
        &user,
        &partition,
        Authority::Password(&current.machine),
        Authority::Password(&current.home),
        &new,
        &verifier,
        confirm,
    )?;
    if changed && let Err(error) = devices::rotate(root, &user, &new, &partition) {
        eprintln!("Could not rotate enrollment credential: {error:#}");
    }
    std::io::stdout().write_all(b"D")?;
    Ok(())
}

pub fn reset(user: &str, home: &Secret, new: &Secret) -> Result<()> {
    account::check_password(new)?;
    let home = keys::recovery_key(home)?;
    let account = Account::named(user)?;
    let admin = activation::personal(&account, &home)?;
    let new_keys = DiskKeys::password(&account.id, new)?;
    let _lock = layout::wait_claim()?;
    let account = Account::named(user)?;
    ensure!(
        !Path::new(&format!("/run/user/{}", account.uid)).try_exists()?
            && blocks::mount_at(&account.target()).is_none()
            && blocks::mount_at(&home::home(&account.id).0).is_none(),
        "Sign out first"
    );
    let partition = device()?;
    ensure!(
        startup::required(&startup::metadata(&partition)?)? == account.trusted_startup,
        "Startup policy changed"
    );
    let access = account::Access::personal(&partition, &account.id, &admin.machine)?;
    home::with_access(&partition, &access, || {
        account.verify()?;
        account::verify_recovery(&account.image(), &home)?;
        replace(
            &account,
            &partition,
            Authority::PersonalRecovery(&admin.machine),
            Authority::Recovery(&home),
            &new_keys,
            &verifier::generate(new)?,
            || Ok(true),
        )?;
        account.clear_failures()?;
        account.complete_activation()
    })
}

pub(in crate::disk::login) fn activate(
    user: &Account,
    partition: &Path,
    admin: &DiskKeys,
    phrase: &Secret,
    password: &Secret,
) -> Result<()> {
    let phrase = keys::recovery_key(phrase)?;
    replace(
        user,
        partition,
        Authority::PersonalRecovery(&admin.machine),
        Authority::Recovery(&phrase),
        &DiskKeys::password(&user.id, password)?,
        &verifier::generate(password)?,
        || Ok(true),
    )?;
    Ok(())
}

fn replace(
    user: &Account,
    partition: &Path,
    outer: Authority<'_>,
    inner: Authority<'_>,
    new: &DiskKeys,
    verifier: &Secret,
    apply: impl FnOnce() -> Result<bool>,
) -> Result<bool> {
    finish_pending(user, partition, outer, inner)?;
    let machine_device = (!user.trusted_startup).then_some(partition);
    let image = user.image();
    let pending = Pending {
        machine: machine_device
            .map(|path| Reservation::plan(path, &user.id))
            .transpose()?,
        home: Reservation::plan(&image, &user.id)?,
    };
    paths::write_private(&user.changing(), &serde_json::to_vec(&pending)?)?;
    File::open(PRIVATE)?.sync_all()?;
    let staged = pending
        .machine
        .zip(machine_device)
        .map(|(reservation, path)| reservation.stage(path, &user.id, outer, &new.machine))
        .transpose()
        .and_then(|machine| {
            Ok((
                machine,
                pending.home.stage(&image, &user.id, inner, &new.home)?,
            ))
        });
    let (machine, home) = match staged {
        Ok(changes) => changes,
        Err(error) => {
            finish_pending(user, partition, outer, inner)?;
            return Err(error);
        }
    };
    let changed = apply()?;
    if changed {
        user.store_password(verifier)?;
    }
    let inner = home.finish(changed);
    let outer = machine.map_or(Ok(()), |change| change.finish(changed));
    inner.and(outer)?;
    user.complete()?;
    Ok(changed)
}
