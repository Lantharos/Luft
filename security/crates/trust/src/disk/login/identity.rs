use std::fs;
use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_identity::accounts::database;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::{Account, PRIVATE, private_dir};
use crate::paths;

#[derive(Serialize, Deserialize, PartialEq)]
struct Identity {
    account: Account,
    shell: String,
    directory: String,
    groups: Vec<(String, u32)>,
    shadow: [u8; 32],
}

impl Account {
    pub(super) fn identity(&self) -> Result<Vec<u8>> {
        Ok(serde_json::to_vec(&self.inspect()?)?)
    }

    fn inspect(&self) -> Result<Identity> {
        let passwd = database(Path::new("/etc"), "passwd")?;
        let mut system_users = std::collections::HashSet::new();
        for line in passwd.lines() {
            let row: Vec<_> = line.split(':').collect();
            ensure!(row.len() == 7, "Invalid passwd entry");
            let uid: u32 = row[2].parse()?;
            if uid == 0 {
                ensure!(row[0] == "root", "Unexpected root account");
            } else if uid < 1000 {
                if row[0] == "greetd" {
                    ensure!(
                        row[6].ends_with("/nologin") || row[6].ends_with("/false"),
                        "Unexpected greeter account"
                    );
                }
                system_users.insert(row[0]);
            }
        }
        let mut entries = passwd
            .lines()
            .map(|line| line.split(':').collect::<Vec<_>>())
            .filter(|row| {
                row.first() == Some(&self.user.as_str())
                    || row.get(2).and_then(|id| id.parse().ok()) == Some(self.uid)
            });
        let row = entries.next().context("Missing account")?;
        ensure!(
            row.len() == 7
                && row[0] == self.user
                && row[1] == "x"
                && row[2].parse::<u32>()? == self.uid
                && row[3].parse::<u32>()? == self.gid
                && entries.next().is_none(),
            "Conflicting account identity"
        );
        let mut groups = Vec::new();
        for line in database(Path::new("/etc"), "group")?.lines() {
            let mut fields = line.split(':');
            let Some((name, rest)) = fields.next().zip(fields.nth(1)) else {
                continue;
            };
            let gid = rest.parse::<u32>()?;
            if gid == self.gid
                || fields
                    .next()
                    .is_some_and(|members| members.split(',').any(|member| member == self.user))
            {
                groups.push((name.to_owned(), gid));
            }
        }
        groups.sort_unstable();
        let shadow = database(Path::new("/etc"), "shadow")?;
        for line in shadow.lines() {
            let Some((user, rest)) = line.split_once(':') else {
                continue;
            };
            if system_users.contains(user) {
                let hash = rest.split(':').next().unwrap_or_default();
                ensure!(
                    hash.is_empty() || hash.starts_with(['!', '*']),
                    "System account has a login password"
                );
            }
        }
        let mut records = shadow.lines().filter(|line| {
            line.split_once(':')
                .is_some_and(|(user, _)| user == self.user)
        });
        let digest = Sha256::digest(
            records
                .next()
                .context("Missing password record")?
                .as_bytes(),
        );
        ensure!(records.next().is_none(), "Conflicting password records");
        Ok(Identity {
            account: self.clone(),
            shell: row[6].into(),
            directory: row[5].into(),
            groups,
            shadow: digest.into(),
        })
    }

    pub(super) fn saved(id: &str) -> Result<Self> {
        let saved: Identity = serde_json::from_slice(&fs::read(Path::new(PRIVATE).join(id))?)?;
        Ok(saved.account)
    }

    pub(super) fn verify(&self) -> Result<()> {
        private_dir(Path::new(PRIVATE))?;
        let saved: Identity =
            serde_json::from_slice(&fs::read(Path::new(PRIVATE).join(&self.id))?)?;
        let mut current = self.inspect()?;
        if self.changing().try_exists()? {
            current.shadow = saved.shadow;
        }
        ensure!(saved == current, "Account identity changed");
        Ok(())
    }

    pub(super) fn save_identity(&self) -> Result<()> {
        self.verify()?;
        paths::write_private(&Path::new(PRIVATE).join(&self.id), &self.identity()?)?;
        fs::File::open(PRIVATE)?.sync_all()?;
        Ok(())
    }
}
