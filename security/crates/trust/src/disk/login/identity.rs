use std::collections::HashSet;
use std::fs;
use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_identity::accounts::database;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::{Account, PRIVATE, home, private_dir};

use crate::system::host::uuid;

const NOBODY: u32 = 65534;

#[derive(Serialize, Deserialize, PartialEq)]
struct Identity {
    account: Account,
    shell: String,
    directory: String,
    groups: Vec<(String, u32)>,
    shadow: [u8; 32],
    root_shadow: [u8; 32],
}

fn shadow_digest(shadow: &str, name: &str) -> Result<[u8; 32]> {
    let mut records = shadow
        .lines()
        .filter(|line| line.split_once(':').is_some_and(|(user, _)| user == name));
    let digest = Sha256::digest(
        records
            .next()
            .with_context(|| format!("Missing password record for {name}"))?
            .as_bytes(),
    );
    ensure!(records.next().is_none(), "Conflicting password records");
    Ok(digest.into())
}

pub(super) fn visit(directory: &Path, mut receive: impl FnMut(Account)) -> Result<()> {
    private_dir(directory)?;
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let name = entry.file_name();
        let Some(id) = name.to_str().filter(|id| uuid::is_uuid(id)) else {
            continue;
        };
        ensure!(entry.file_type()?.is_file(), "Invalid account record");
        let saved: Identity = serde_json::from_slice(&fs::read(entry.path())?)?;
        ensure!(saved.account.id == id, "Mismatched account identifier");
        receive(saved.account);
    }
    Ok(())
}

fn allowed_accounts() -> Result<HashSet<(String, u32)>> {
    let mut allowed = HashSet::new();
    let mut register = |account: Account| {
        allowed.insert((account.user, account.uid));
    };
    visit(Path::new(PRIVATE), &mut register)?;
    if let Some(pending) = super::provision::pending_owner()? {
        register(pending);
    }
    let retired = Path::new(home::STATE).join("retired");
    if retired.try_exists()? {
        visit(&retired, register)?;
    }
    Ok(allowed)
}

impl Account {
    pub(super) fn identity(&self) -> Result<Vec<u8>> {
        Ok(serde_json::to_vec(&self.inspect(None)?)?)
    }

    fn inspect(&self, registered: Option<&HashSet<(String, u32)>>) -> Result<Identity> {
        let passwd = database(Path::new("/etc"), "passwd")?;
        let mut system_users = HashSet::new();
        let mut saw_root = false;
        for line in passwd.lines() {
            let row: Vec<_> = line.split(':').collect();
            ensure!(row.len() == 7 && row[1] == "x", "Invalid passwd entry");
            let uid: u32 = row[2].parse()?;
            if uid == 0 {
                ensure!(row[0] == "root" && !saw_root, "Unexpected root account");
                saw_root = true;
            } else if uid < 1000 || uid == NOBODY {
                if row[0] == "greetd" {
                    ensure!(
                        row[6].ends_with("/nologin") || row[6].ends_with("/false"),
                        "Unexpected greeter account"
                    );
                }
                system_users.insert(row[0]);
            } else if let Some(allowed) = registered {
                ensure!(
                    allowed.contains(&(row[0].to_owned(), uid)),
                    "Unexpected local account"
                );
            }
        }
        ensure!(saw_root, "Missing root account");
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
            if user == self.user {
                ensure!(rest.starts_with("*:"), "Expected a private password");
            }
            if system_users.contains(user) {
                let hash = rest.split(':').next().unwrap_or_default();
                ensure!(
                    hash.starts_with(['!', '*']),
                    "System account has a login password"
                );
            }
        }
        Ok(Identity {
            account: self.clone(),
            shell: row[6].into(),
            directory: row[5].into(),
            groups,
            shadow: shadow_digest(&shadow, &self.user)?,
            root_shadow: shadow_digest(&shadow, "root")?,
        })
    }

    pub(super) fn administrator(&self) -> Result<bool> {
        let identity: Identity =
            serde_json::from_slice(&fs::read(Path::new(PRIVATE).join(&self.id))?)?;
        ensure!(identity.account == *self, "Different registered account");
        Ok(identity.groups.iter().any(|(name, _)| name == "wheel"))
    }

    pub(super) fn saved(id: &str) -> Result<Self> {
        let saved: Identity = serde_json::from_slice(&fs::read(Path::new(PRIVATE).join(id))?)?;
        Ok(saved.account)
    }

    pub(super) fn verify(&self) -> Result<()> {
        self.verify_enrollment(&[])
    }

    pub(super) fn verify_enrollment(&self, importing: &[(String, u32)]) -> Result<()> {
        let mut allowed = allowed_accounts()?;
        allowed.extend(importing.iter().cloned());
        let saved: Identity =
            serde_json::from_slice(&fs::read(Path::new(PRIVATE).join(&self.id))?)?;
        let current = self.inspect(Some(&allowed))?;
        ensure!(saved == current, "Account identity changed");
        Ok(())
    }
}
