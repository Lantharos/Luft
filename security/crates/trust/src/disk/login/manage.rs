use std::path::Path;

use anyhow::{Context, Result, bail, ensure};

use super::{Account, device, password, provision, recovery, require_trusted_startup, retire};
use crate::disk::unlock::{account, keys};
use crate::system::host::{blocks, command::Tool};
use crate::system::secrets::secret::Secret;

fn add(
    admin: &Account,
    user: &str,
    authorization: &Secret,
    phrase: &Secret,
    password: &Secret,
) -> Result<()> {
    ensure!(
        (1..=32).contains(&user.len())
            && user.as_bytes()[0].is_ascii_lowercase()
            && user
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"_-".contains(&b)),
        "Invalid user name"
    );
    account::check_password(password)?;
    ensure!(
        keys::recovery_key(authorization)? != keys::recovery_key(phrase)?,
        "Choose a different personal recovery key"
    );
    let partition = device()?;
    admin.access(&partition, authorization)?;
    let name = blocks::kernel_name(&partition).context("Missing data partition")?;
    let size = (blocks::size_bytes(&name) >> 20)
        .checked_sub(4096)
        .context("Insufficient data space")?;
    let resuming = super::provision::pending_owner()?.is_some_and(|pending| pending.user == user)
        && super::local(user).is_ok();
    if !resuming {
        Tool::new("useradd")
            .args([
                "--no-create-home",
                "--home-dir",
                &format!("/var/home/{user}"),
                "--",
                user,
            ])
            .status()?;
    }
    let result = (|| {
        if !resuming {
            let input = Secret::from(format!("{user}:{}\n", password.text()));
            Tool::new("chpasswd")
                .args(["--crypt-method", "YESCRYPT"])
                .input(&input)
                .status()?;
        }
        provision(
            user,
            size,
            Some((&admin.user, authorization)),
            None,
            phrase,
            Some(password),
        )?;
        Ok(())
    })();
    if result.is_err()
        && !resuming
        && !Path::new(super::PRIVATE).join(".provision").try_exists()?
        && Account::named(user).is_err()
    {
        Tool::new("userdel").args(["--", user]).status()?;
    }
    result
}

pub fn change(
    uid: u32,
    operation: &str,
    user: &str,
    authorization: &Secret,
    phrase: &Secret,
    password: &Secret,
) -> Result<()> {
    let admin = Account::read(uid)?;
    ensure!(admin.active()?, "Sign in before managing accounts");
    admin.verify()?;
    match operation {
        "add" => add(&admin, user, authorization, phrase, password),
        "reset" => password::reset(user, phrase, password),
        "retire" => {
            let owner = Account::named(user)?;
            retire(user, &owner.id, &admin.user, authorization)?;
            Tool::new("userdel").args(["--", user]).status()
        }
        "replace" => recovery::replace(uid, authorization, password, phrase),
        "fingerprint" | "forget-fingerprint" => {
            ensure!(user == admin.user, "Different fingerprint account");
            super::fingerprint::change(&admin, authorization, operation == "fingerprint")
        }
        "enable" => super::policy::enable(admin, authorization),
        "reseal" => require_trusted_startup(&device()?, Some(&admin.user), authorization),
        _ => bail!("Unknown account action"),
    }
}
