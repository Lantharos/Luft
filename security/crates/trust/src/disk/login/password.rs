use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};

use super::{Account, PRIVATE, device, layout};
use crate::disk::unlock::account::{self, Authority, Reservation};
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

pub(super) fn reconcile(account: &Account, password: &Secret) -> Result<()> {
    finish_pending(
        account,
        Authority::Password(password),
        Authority::Password(password),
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
    let password = Authority::Password(&current);
    replace(&user, password, password, &new, confirm)?;
    std::io::stdout().write_all(b"D")?;
    Ok(())
}

pub fn reset(user: &str, machine: &Secret, home: &Secret, new: &Secret) -> Result<()> {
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
    let machine = keys::recovery_key(machine)?;
    let home = keys::recovery_key(home)?;
    ensure!(machine != home, "Expected both recovery keys");
    super::home::with_recovery(&device()?, &machine, || {
        account.verify()?;
        account::verify_recovery(&account.image(), &home)?;
        replace(
            &account,
            Authority::Recovery(&machine),
            Authority::Recovery(&home),
            new,
            || {
                let input = Secret::from(format!("{user}:{}\n", new.text()));
                Tool::new("chpasswd")
                    .args(["--crypt-method", "YESCRYPT"])
                    .input(&input)
                    .status()?;
                Ok(true)
            },
        )
    })
}

fn replace(
    user: &Account,
    outer: Authority<'_>,
    inner: Authority<'_>,
    new: &Secret,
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
        .map(|(reservation, path)| reservation.stage(&path, &user.id, outer, new))
        .transpose()?;
    let home = match pending.home.stage(&image, &user.id, inner, new) {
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
