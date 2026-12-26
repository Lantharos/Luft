use anyhow::{Result, bail, ensure};

use super::provision::require_trusted_startup;
use super::{identity, provision, retirement};
use crate::disk::home;
use crate::disk::login::account::Account;
use crate::disk::login::credentials::{fingerprint, password, recovery};
use crate::disk::login::partition::device;
use crate::disk::login::requirements::policy;
use crate::disk::unlock::account;
use crate::system::host::command::Tool;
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
    provision::discard_unpublished(&partition, &access)?;
    ensure!(home::spare()? > 0, "Insufficient data space");
    ensure!(!identity::exists(user)?, "Account already exists");
    provision::add(user)?;
    let result = Tool::new("useradd")
        .args([
            "--no-create-home",
            "--password",
            "*",
            "--home-dir",
            &format!("/var/home/{user}"),
            "--",
            user,
        ])
        .status()
        .and_then(|()| {
            provision::enroll(
                user,
                provision::Sponsor::Existing(&access),
                phrase,
                Some(password),
            )
        });
    if result.is_err()
        && let Err(error) = provision::discard_unpublished(&partition, &access)
    {
        eprintln!("Couldn't take back the account for {user}: {error:#}");
    }
    result.map(drop)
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
        "retire" | "delete" => {
            admin.confirm(authorization)?;
            let home = retirement::authorized(user, &admin)?;
            Tool::new("userdel").args(["--", user]).status()?;
            identity::keep()?;
            if operation == "delete"
                && let Some(home) = home
            {
                retirement::erase(&home)?;
            }
            Ok(())
        }
        "erase" => {
            admin.confirm(authorization)?;
            retirement::erase(user)
        }
        "restore" => {
            ensure!(
                luft_policy::Policy::load().accounts.add,
                luft_policy::MANAGED
            );
            retirement::restore(user, &admin.authorize(authorization)?, password)
        }
        "create" | "replace" => {
            ensure!(
                user == admin.user && (operation == "replace") == admin.has_recovery()?,
                "Recovery status changed"
            );
            recovery::replace(uid, password, phrase)
        }
        "remove" => recovery::remove(&admin, password),
        "request" => policy::request(&admin, authorization),
        "fingerprint" | "forget-fingerprint" => {
            ensure!(user == admin.user, "Different fingerprint account");
            fingerprint::change(&admin, authorization, operation == "fingerprint")
        }
        "enable" => policy::enable(admin, authorization, phrase),
        "reseal" => require_trusted_startup(&device()?, Some(&admin.user), authorization),
        _ => bail!("Unknown account action"),
    }
}
