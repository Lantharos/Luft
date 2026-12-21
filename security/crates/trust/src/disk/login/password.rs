use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};

use super::{Account, PRIVATE, device, layout};
use crate::disk::unlock::account::{self, Authority, DiskKeys, Reservation};
use crate::disk::unlock::keys;
use crate::paths;
use crate::system::host::{blocks, command::Tool};
use crate::system::secrets::secret::Secret;

#[derive(serde::Serialize, serde::Deserialize)]
struct Pending {
    machine: Option<Reservation>,
    home: Reservation,
}

impl Account {
    pub(super) fn changing(&self) -> PathBuf {
        Path::new(PRIVATE).join(format!("{}.changing", self.id))
    }

    fn complete(&self) -> Result<()> {
        fs::remove_file(self.changing())?;
        File::open(PRIVATE)?.sync_all()?;
        Ok(())
    }
}

pub(super) fn reconcile(account: &Account, password: &DiskKeys) -> Result<()> {
    finish_pending(
        account,
        Authority::Password(&password.machine),
        Authority::Password(&password.home),
    )
}

fn finish_pending(account: &Account, machine: Authority<'_>, home: Authority<'_>) -> Result<()> {
    if account.changing().try_exists()? {
        let pending: Pending = serde_json::from_slice(&fs::read(account.changing())?)?;
        pending
            .home
            .reconcile(&account.image(), &account.id, home)?;
        if let Some(reservation) = pending.machine {
            reservation.reconcile(&device()?, &account.id, machine)?;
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
        b'A' | b'R' => return super::devices::change(uid, operation[0] == b'A', &mut input),
        b'P' => (),
        _ => anyhow::bail!("Unexpected credential operation"),
    }
    let current = secret(&mut input)?;
    let new = secret(&mut input)?;
    drop(input);
    let _lock = layout::claim()?;
    let user = Account::read(uid)?;
    ensure!(user.active()?, "Sign in before changing the password");
    let mount = super::home::home(&user.id).0;
    super::devices::reconcile(&user, Path::new(&mount), "")?;
    account::check_password(&new)?;
    let current = DiskKeys::password(&user.id, &current)?;
    let new = DiskKeys::password(&user.id, &new)?;
    replace(
        &user,
        Authority::Password(&current.machine),
        Authority::Password(&current.home),
        &new,
        confirm,
    )?;
    std::io::stdout().write_all(b"D")?;
    Ok(())
}

pub fn reset(user: &str, machine: Option<&Secret>, home: &Secret, new: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let account = Account::read(super::local(user)?.0)?;
    ensure!(account.user == user, "Different login name");
    ensure!(
        !Path::new(&format!("/run/user/{}", account.uid)).try_exists()?
            && blocks::mount_at(&account.target()).is_none()
            && blocks::mount_at(&super::home::home(&account.id).0).is_none(),
        "Sign out first"
    );
    account::check_password(new)?;
    let home = keys::recovery_key(home)?;
    let admin = super::activation::personal(&account, &home)?;
    let partition = device()?;
    let reset = || {
        account.verify()?;
        account::verify_recovery(&account.image(), &home)?;
        replace(
            &account,
            Authority::Enrollment(&admin.machine),
            Authority::Recovery(&home),
            &DiskKeys::password(&account.id, new)?,
            || {
                let input = Secret::from(format!("{user}:{}\n", new.text()));
                Tool::new("chpasswd")
                    .args(["--crypt-method", "YESCRYPT"])
                    .input(&input)
                    .status()?;
                Ok(true)
            },
        )?;
        account.complete_activation()
    };
    if let Some(machine) = machine {
        ensure!(
            account.trusted_startup,
            "Only the personal recovery key is needed"
        );
        super::home::with_recovery(&partition, machine, reset)
    } else {
        super::home::with_personal_recovery(
            &partition,
            &account.id,
            account.trusted_startup,
            &admin.machine,
            reset,
        )
    }
}

pub(super) fn activate(user: &Account, admin: &DiskKeys, password: &Secret) -> Result<()> {
    account::check_password(password)?;
    replace(
        user,
        Authority::Enrollment(&admin.machine),
        Authority::Enrollment(&admin.home),
        &DiskKeys::password(&user.id, password)?,
        || Ok(true),
    )
}

fn replace(
    user: &Account,
    outer: Authority<'_>,
    inner: Authority<'_>,
    new: &DiskKeys,
    apply: impl FnOnce() -> Result<bool>,
) -> Result<()> {
    finish_pending(user, outer, inner)?;
    let partition = user.machine()?;
    let image = user.image();
    let pending = Pending {
        machine: partition
            .as_ref()
            .map(|path| Reservation::plan(path, &user.id))
            .transpose()?,
        home: Reservation::plan(&image, &user.id)?,
    };
    paths::write_private(&user.changing(), &serde_json::to_vec(&pending)?)?;
    File::open(PRIVATE)?.sync_all()?;
    let machine = pending
        .machine
        .zip(partition)
        .map(|(reservation, path)| reservation.stage(&path, &user.id, outer, &new.machine))
        .transpose()?;
    let home = match pending.home.stage(&image, &user.id, inner, &new.home) {
        Ok(change) => change,
        Err(error) => {
            if let Some(machine) = machine {
                machine.finish(false)?;
            }
            return Err(error);
        }
    };
    let changed = apply()?;
    let inner = home.finish(changed);
    let outer = machine.map_or(Ok(()), |change| change.finish(changed));
    inner.and(outer)?;
    user.complete()
}
