use std::path::Path;

use anyhow::{Context, Result, bail, ensure};
use luft_i18n::t;
use zeroize::Zeroizing;

use super::deployment::Deployment;
use super::setup_account;
use crate::L10N;
use crate::system::command::Tool;

pub const HOMES: &str = "/var/home";
const PEOPLE: std::ops::Range<u32> = 1000..60000;

pub struct Account {
    pub name: String,
    pub full_name: String,
    pub password: Zeroizing<String>,
    pub recovery_key: Zeroizing<String>,
}

pub fn ids(etc: &Path, name: &str) -> Result<String> {
    let passwd = std::fs::read_to_string(etc.join("passwd"))?;
    passwd
        .lines()
        .map(|line| line.split(':').collect::<Vec<_>>())
        .find(|fields| fields.first() == Some(&name))
        .and_then(|fields| Some(format!("{}:{}", fields.get(2)?, fields.get(3)?)))
        .with_context(|| t!(L10N, "installer-account-not-saved"))
}

/// The accounts of people, as opposed to the system's own.
pub fn people(etc: &Path) -> Result<Vec<String>> {
    let passwd = std::fs::read_to_string(etc.join("passwd"))?;
    Ok(passwd
        .lines()
        .filter_map(|line| {
            let mut fields = line.split(':');
            let name = fields.next()?;
            PEOPLE
                .contains(&fields.nth(1)?.parse::<u32>().ok()?)
                .then(|| name.to_owned())
        })
        .collect())
}

impl Deployment {
    /// Relabels the files accounts are in, which the tools that change them write again.
    fn relabel_accounts(&self) -> Result<()> {
        let records = ["passwd", "shadow", "group", "gshadow"]
            .into_iter()
            .flat_map(|name| [self.etc(name), self.etc(&format!("{name}-"))])
            .filter(|path| path.exists())
            .collect::<Vec<_>>();
        self.relabel(&records)
    }

    pub fn remove_account(&self, user: &str) -> Result<()> {
        Tool::new("userdel")
            .arg("--root")
            .arg(&self.root)
            .args(["--force", "--remove", user])
            .run()?;
        self.relabel_accounts()
    }
}

impl Account {
    pub fn check(&self) -> Result<()> {
        let mut letters = self.name.chars();
        let valid_name = self.name.len() <= 32
            && self.name != setup_account::NAME
            && letters
                .next()
                .is_some_and(|first| first.is_ascii_lowercase() || first == '_')
            && letters
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-');
        if !valid_name {
            bail!(t!(L10N, "installer-user-name-invalid"));
        }
        if self.full_name.contains([':', '\n', ',']) {
            bail!(t!(L10N, "installer-full-name-invalid"));
        }
        self.check_password()
    }

    pub fn check_password(&self) -> Result<()> {
        if self.password.is_empty() || self.password.contains('\n') {
            bail!(t!(L10N, "installer-password-missing"));
        }
        Ok(())
    }

    /// Checks that the account can have an encrypted home.
    pub fn check_private(&self, recovery_required: bool) -> Result<()> {
        ensure!(
            !recovery_required || !self.recovery_key.is_empty(),
            t!(L10N, "installer-managed-recovery")
        );
        if !self.recovery_key.is_empty() {
            let words: Vec<_> = self
                .recovery_key
                .split(' ')
                .take(luft_recovery_key::WORDS + 1)
                .collect();
            ensure!(
                words
                    .as_slice()
                    .try_into()
                    .is_ok_and(luft_recovery_key::checks),
                t!(L10N, "installer-recovery-key-invalid")
            );
        }
        let password = self.password.as_str();
        ensure!(
            password.len() < 512
                && password.chars().count() >= 8
                && !password.contains(['\r', '\0'])
                && !matches!(
                    luft_recovery_key::read(password.as_bytes()),
                    luft_recovery_key::Reading::Key(_)
                ),
            t!(L10N, "installer-private-password")
        );
        Ok(())
    }

    pub fn ids(&self, deployment: &Deployment) -> Result<String> {
        ids(&deployment.etc(""), &self.name)
    }

    pub(super) fn register(&self, deployment: &Deployment) -> Result<()> {
        self.check()?;
        let home = format!("{HOMES}/{}", self.name);
        Tool::new("useradd")
            .arg("--root")
            .arg(&deployment.root)
            .args([
                "--password",
                "*",
                "--groups",
                "wheel",
                "--no-create-home",
                "--home-dir",
                &home,
            ])
            .args(["--comment", &self.full_name, &self.name])
            .run()?;
        deployment.relabel_accounts()
    }

    pub(super) fn populate(&self, deployment: &Deployment) -> Result<()> {
        let folder = deployment.var(&format!("home/{}", self.name));
        std::fs::create_dir_all(&folder)?;
        Tool::new("cp")
            .args(["--archive", "--no-target-directory"])
            .arg(deployment.etc("skel"))
            .arg(&folder)
            .run()?;
        let ids = self.ids(deployment)?;
        Tool::new("chown")
            .args(["--recursive", &ids])
            .arg(&folder)
            .run()?;
        Tool::new("chmod").arg("0700").arg(&folder).run()?;
        deployment.relabel(&[folder])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn account(name: &str, full_name: &str) -> Account {
        Account {
            name: name.to_owned(),
            full_name: full_name.to_owned(),
            password: Zeroizing::new("correct horse".to_owned()),
            recovery_key: Zeroizing::default(),
        }
    }

    #[test]
    fn names_must_be_safe_for_passwd() {
        assert!(account("ada", "Ada Lovelace").check().is_ok());
        assert!(account("Ada", "Ada").check().is_err());
        assert!(account("ada:0", "Ada").check().is_err());
        assert!(account("-ada", "Ada").check().is_err());
        assert!(account("ada", "Ada:0:0").check().is_err());
    }
}
