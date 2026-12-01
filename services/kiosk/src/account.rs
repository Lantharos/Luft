use std::fs;
use std::path::PathBuf;

use anyhow::{Context, Result, bail};
use tokio::process::Command;

const PEOPLE: &str = "/etc/passwd";

/// An account as the account files have it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Account {
    pub name: String,
    pub uid: u32,
    pub gid: u32,
    pub home: PathBuf,
}

fn parse(line: &str) -> Option<Account> {
    let fields: Vec<&str> = line.split(':').collect();
    Some(Account {
        name: (*fields.first()?).to_owned(),
        uid: fields.get(2)?.parse().ok()?,
        gid: fields.get(3)?.parse().ok()?,
        home: PathBuf::from(fields.get(5)?),
    })
}

fn find(found: impl Fn(&Account) -> bool) -> Option<Account> {
    fs::read_to_string(PEOPLE)
        .ok()?
        .lines()
        .filter_map(parse)
        .find(found)
}

impl Account {
    pub fn named(name: &str) -> Option<Self> {
        find(|account| account.name == name)
    }

    pub fn by_uid(uid: u32) -> Option<Self> {
        find(|account| account.uid == uid)
    }
}

/// The kiosk's account, made with a home and no password when it doesn't exist yet.
pub async fn ensure(name: &str) -> Result<Account> {
    if let Some(account) = Account::named(name) {
        return Ok(account);
    }
    let status = Command::new("useradd")
        .args(["--create-home", "--comment", "Kiosk", "--"])
        .arg(name)
        .status()
        .await
        .context("Running useradd")?;
    if !status.success() {
        bail!("useradd couldn't make the kiosk account {name}: {status}");
    }
    Account::named(name).with_context(|| format!("The kiosk account {name} didn't appear"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_an_account_line() {
        assert_eq!(
            parse("kiosk:x:1003:1003:Kiosk:/var/home/kiosk:/bin/bash"),
            Some(Account {
                name: "kiosk".into(),
                uid: 1003,
                gid: 1003,
                home: PathBuf::from("/var/home/kiosk"),
            })
        );
        assert_eq!(parse("broken:x:none"), None);
    }
}
