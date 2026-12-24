use anyhow::{Context, Result, bail, ensure};

use super::{Account, device, password, provision, recovery, require_trusted_startup};
use crate::disk::unlock::account;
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
    let policy = luft_policy::Policy::load();
    ensure!(policy.accounts.add, luft_policy::MANAGED);
    ensure!(
        !policy.encryption.needs_recovery() || !phrase.is_empty(),
        luft_policy::MANAGED
    );
    account::check_password(password)?;
    ensure!(
        !admin.trusted_startup || !phrase.is_empty(),
        "Trusted startup requires a personal recovery key"
    );
    let partition = device()?;
    let access = admin.authorize(authorization)?;
    super::provision::discard_unpublished(&partition, &access)?;
    let name = blocks::kernel_name(&partition).context("Missing data partition")?;
    let size = (blocks::size_bytes(&name) >> 20)
        .checked_sub(4096)
        .context("Insufficient data space")?;
    Tool::new("useradd")
        .args([
            "--no-create-home",
            "--password",
            "*",
            "--home-dir",
            &format!("/var/home/{user}"),
            "--",
            user,
        ])
        .status()?;
    let result = (|| {
        provision::enroll(
            user,
            size,
            provision::Sponsor::Existing(&access),
            phrase,
            Some(password),
            &[],
        )?;
        Ok(())
    })();
    if result.is_err() {
        let _ = super::provision::discard_unpublished(&partition, &access);
        if Account::named(user).is_err() && super::local(user).is_ok() {
            let _ = Tool::new("userdel").args(["--", user]).status();
        }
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
            admin.confirm(authorization)?;
            super::retirement::authorized(user, &admin)?;
            Tool::new("userdel").args(["--", user]).status()
        }
        "create" | "replace" => {
            ensure!(
                user == admin.user && (operation == "replace") == admin.has_recovery()?,
                "Recovery status changed"
            );
            recovery::replace(uid, password, phrase)
        }
        "remove" => recovery::remove(&admin, password),
        "request" => super::policy::request(&admin, authorization),
        "fingerprint" | "forget-fingerprint" => {
            ensure!(user == admin.user, "Different fingerprint account");
            super::fingerprint::change(&admin, authorization, operation == "fingerprint")
        }
        "enable" => super::policy::enable(admin, authorization, phrase),
        "reseal" => require_trusted_startup(&device()?, Some(&admin.user), authorization),
        _ => bail!("Unknown account action"),
    }
}
