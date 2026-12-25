use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use anyhow::{Context, Result, bail, ensure};
use luft_identity::accounts::database;
use serde_json::Value;
use zeroize::Zeroizing;

const MARKER: &str = "/sysroot/luft-accounts";
const DEPLOYMENTS: &str = "/sysroot/state/deploy";

pub fn supported(config: Option<&Value>) -> Result<bool> {
    Ok(compatible(config, Path::new(MARKER).try_exists()?))
}

fn compatible(config: Option<&Value>, split: bool) -> bool {
    let Some(config) = config else {
        return false;
    };
    let layout = if split { "account-v2" } else { "system" };
    let Some(layouts) = config.pointer("/config/Labels/com.lantharos.storage-layouts") else {
        return !split;
    };
    layouts
        .as_str()
        .is_some_and(|list| list.split_ascii_whitespace().any(|value| value == layout))
}

pub const INCOMPATIBLE: &str = "This version of Luft cannot open the storage on this computer.";

#[derive(PartialEq)]
struct Person<'a> {
    uid: u32,
    gid: &'a str,
    home: &'a str,
    shell: &'a str,
    password: &'a str,
    groups: BTreeSet<(&'a str, &'a str)>,
}

struct Accounts {
    passwd: Zeroizing<String>,
    shadow: Zeroizing<String>,
    group: Zeroizing<String>,
}

impl Accounts {
    fn read(directory: &Path) -> Result<Self> {
        Ok(Self {
            passwd: database(directory, "passwd")?,
            shadow: database(directory, "shadow")?,
            group: database(directory, "group")?,
        })
    }

    fn people(&self) -> Result<BTreeMap<&str, Person<'_>>> {
        let mut people = BTreeMap::new();
        for line in self.passwd.lines() {
            let fields: Vec<&str> = line.split(':').collect();
            let [name, _, uid, gid, _, home, shell] = fields[..] else {
                bail!("Invalid local account");
            };
            let uid: u32 = uid.parse()?;
            if uid < 1000 || uid == 65534 {
                continue;
            }
            let person = Person {
                uid,
                gid,
                home,
                shell,
                password: self
                    .shadow
                    .lines()
                    .find(|entry| entry.split_once(':').is_some_and(|(user, _)| user == name))
                    .context("Missing local password record")?,
                groups: BTreeSet::new(),
            };
            ensure!(
                people.insert(name, person).is_none(),
                "Duplicate local account"
            );
        }
        for line in self.group.lines() {
            let mut fields = line.splitn(4, ':');
            let group = fields.next().context("Missing group")?;
            let gid = fields.nth(1).context("Missing group ID")?;
            let members = fields.next().context("Missing group membership")?;
            for name in members.split(',') {
                if let Some(person) = people.get_mut(name) {
                    person.groups.insert((group, gid));
                }
            }
        }
        Ok(people)
    }
}

/// Whether everyone here can sign in to the version kept to go back to. Its `/etc` is its own,
/// unlike a staged version's, which gets the running one's accounts at shutdown.
pub fn check_accounts(rollback: Option<&str>) -> Result<()> {
    if !Path::new(MARKER).try_exists()? {
        return Ok(());
    }
    let digest = rollback.context("Missing rollback deployment")?;
    ensure!(
        !digest.is_empty() && digest.bytes().all(|c| c.is_ascii_hexdigit()),
        "Invalid deployment"
    );
    let previous = Accounts::read(&Path::new(DEPLOYMENTS).join(digest).join("etc"))?;
    let current = Accounts::read(Path::new("/etc"))?;
    ensure!(
        current.people()? == previous.people()?,
        "The earlier version has different sign-in details. Rolling back could lock you out."
    );
    Ok(())
}
