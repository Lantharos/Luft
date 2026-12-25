use std::path::Path;

use anyhow::{Context, Result, bail};
use luft_i18n::t;
use zeroize::Zeroizing;

use super::deployment::Deployment;
use super::keyring;
use super::setup_account;
use crate::L10N;
use crate::system::command::Tool;

pub const HOMES: &str = "/var/home";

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

    pub fn ids(&self, deployment: &Deployment) -> Result<String> {
        ids(&deployment.etc(""), &self.name)
    }

    pub fn create(&self, deployment: &Deployment) -> Result<()> {
        self.register(deployment)?;
        Tool::new("chpasswd")
            .arg("--root")
            .arg(&deployment.root)
            .args(["--crypt-method", "YESCRYPT"])
            .input(Zeroizing::new(format!("{}:{}\n", self.name, *self.password)).as_bytes())
            .run()?;
        deployment.relabel(&[deployment.etc("shadow"), deployment.etc("shadow-")])?;
        self.populate(deployment, true)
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
        let records = ["passwd", "shadow", "group", "gshadow"]
            .into_iter()
            .flat_map(|name| [deployment.etc(name), deployment.etc(&format!("{name}-"))])
            .filter(|path| path.exists())
            .collect::<Vec<_>>();
        deployment.relabel(&records)
    }

    pub(super) fn populate(&self, deployment: &Deployment, handoff: bool) -> Result<()> {
        let folder = deployment.var(&format!("home/{}", self.name));
        std::fs::create_dir_all(&folder)?;
        Tool::new("cp")
            .args(["--archive", "--no-target-directory"])
            .arg(deployment.etc("skel"))
            .arg(&folder)
            .run()?;
        let ids = self.ids(deployment)?;
        let uid = ids.split(':').next().unwrap_or_default();
        if handoff {
            deployment.relabel(&[keyring::prepare(deployment, &folder, uid, &self.password)?])?;
        }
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
