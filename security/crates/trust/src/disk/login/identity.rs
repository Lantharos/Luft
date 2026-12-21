use std::fs;
use std::path::Path;

use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::{Account, PRIVATE, private_dir};
use crate::paths;
use crate::system::secrets::secret::Secret;

#[derive(Serialize, Deserialize, PartialEq)]
struct Identity {
    account: Account,
    shell: String,
    directory: String,
    groups: Vec<(String, u32)>,
    shadow: [u8; 32],
}

fn database(name: &str) -> Result<Secret> {
    let path = Path::new("/etc").join(name);
    ensure!(
        path.symlink_metadata()?.is_file(),
        "Unexpected account database"
    );
    Ok(Secret::from(fs::read_to_string(path)?))
}

impl Account {
    pub(super) fn identity(&self) -> Result<Vec<u8>> {
        Ok(serde_json::to_vec(&self.inspect()?)?)
    }

    fn inspect(&self) -> Result<Identity> {
        let passwd = database("passwd")?;
        let mut entries = passwd
            .text()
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
        for line in database("group")?.text().lines() {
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
        let shadow = database("shadow")?;
        let mut records = shadow.text().lines().filter(|line| {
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
