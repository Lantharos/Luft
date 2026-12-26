use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use luft_identity::accounts::database;
use zeroize::Zeroizing;

use super::people::{self, HOMES, Person};
use super::{settings, sign_in::ROOT};

const SYSTEM_GROUPS: std::ops::Range<u32> = 201..1000;

fn save(etc: &Path, name: &str, contents: &str) -> Result<()> {
    let mut file = OpenOptions::new()
        .write(true)
        .custom_flags(libc::O_NOFOLLOW)
        .open(etc.join(name))?;
    ensure!(file.metadata()?.nlink() == 1, "Shared account database");
    file.set_len(0)?;
    file.write_all(contents.as_bytes())?;
    Ok(file.sync_all()?)
}

fn groups(source: &str, people: &[Person]) -> Result<BTreeMap<String, (u32, String)>> {
    let primary: BTreeSet<_> = people.iter().map(|person| person.gid).collect();
    let mut selected = BTreeMap::new();
    let mut ids = BTreeSet::new();
    for row in source.lines() {
        let [name, _, number, members]: [&str; 4] = row
            .split(':')
            .collect::<Vec<_>>()
            .try_into()
            .ok()
            .context("Invalid group")?;
        let gid = number.parse()?;
        let users = members
            .split(',')
            .filter(|user| people.iter().any(|person| person.name == *user))
            .collect::<Vec<_>>()
            .join(",");
        if primary.contains(&gid) || !users.is_empty() {
            ensure!(
                ids.insert(gid) && selected.insert(name.to_owned(), (gid, users)).is_none(),
                "Conflicting groups"
            );
        }
    }
    ensure!(primary.is_subset(&ids), "Missing primary group");
    Ok(selected)
}

/// Gives the groups people are in the numbers they have in the new system. Groups it doesn't know
/// keep theirs, unless it uses that number for another one.
fn settle_groups(
    current: &str,
    selected: &mut BTreeMap<String, (u32, String)>,
    people: &[Person],
) -> Result<()> {
    let known = current
        .lines()
        .map(|row| {
            let mut fields = row.split(':');
            let name = fields.next().context("Invalid group record")?;
            Ok((
                name,
                fields.nth(1).context("Invalid group record")?.parse()?,
            ))
        })
        .collect::<Result<BTreeMap<&str, u32>>>()?;
    let mut used: BTreeSet<u32> = known.values().copied().collect();
    used.extend(selected.values().map(|(gid, _)| *gid));
    for (name, (gid, _)) in selected {
        let next = match known.get(name.as_str()) {
            Some(id) => *id,
            None if known.values().any(|id| id == gid) => SYSTEM_GROUPS
                .rev()
                .find(|id| !used.contains(id))
                .context("No free group number")?,
            None => continue,
        };
        ensure!(
            next == *gid || !people.iter().any(|person| person.gid == *gid),
            "Different group ID for {name}"
        );
        used.insert(next);
        *gid = next;
    }
    Ok(())
}

fn merge_groups(
    current: &str,
    selected: &BTreeMap<String, (u32, String)>,
    shadow: bool,
) -> Zeroizing<String> {
    let mut remaining = selected.clone();
    let mut output = Zeroizing::new(String::new());
    for row in current.lines() {
        output.push_str(row);
        let name = row.split(':').next().unwrap_or_default();
        if let Some((_, users)) = remaining.remove(name) {
            if !users.is_empty() && !row.ends_with(':') {
                output.push(',');
            }
            output.push_str(&users);
        }
        output.push('\n');
    }
    for (name, (id, users)) in remaining {
        if shadow {
            output.push_str(&format!("{name}:!::{users}\n"));
        } else {
            output.push_str(&format!("{name}:x:{id}:{users}\n"));
        }
    }
    output
}

/// The accounts that move, and the password records that go with them.
struct Source {
    people: Vec<Person>,
    passwords: Zeroizing<String>,
    groups: BTreeMap<String, (u32, String)>,
}

impl Source {
    fn read(etc: &Path, homes: &Path) -> Result<Self> {
        let people = people::all(etc, homes)?;
        let shadow = database(etc, "shadow")?;
        let mut passwords = Zeroizing::new(String::new());
        for Person { name, .. } in &people {
            let mut records = shadow
                .lines()
                .filter(|row| row.split(':').next() == Some(name));
            let record = records
                .next()
                .with_context(|| format!("{name} has no password record"))?;
            ensure!(
                records.next().is_none()
                    && record
                        .split(':')
                        .nth(1)
                        .is_some_and(|hash| hash.starts_with('$')),
                "A local password is required for {name}"
            );
            passwords.push_str(record);
            passwords.push('\n');
        }
        let groups = groups(&database(etc, "group")?, &people)?;
        Ok(Self {
            people,
            passwords,
            groups,
        })
    }
}

/// Whether every account can move as it is now.
pub(super) fn check() -> Result<()> {
    Source::read(Path::new("/etc"), &Path::new(ROOT).join(HOMES)).map(drop)
}

fn transfer(state: &Path, source: &Path, target: &Path) -> Result<()> {
    let Source {
        people,
        passwords,
        mut groups,
    } = Source::read(source, &state.join(HOMES))?;
    let mut accounts = database(target, "passwd")?;
    for person in &people {
        ensure!(
            accounts.lines().all(|line| {
                let mut fields = line.split(':');
                fields.next() != Some(&person.name)
                    && fields.nth(1).and_then(|id| id.parse().ok()) != Some(person.uid)
            }),
            "Account conflict for {}",
            person.name
        );
        accounts.push_str(&person.row);
        accounts.push('\n');
    }
    let mut shadow = database(target, "shadow")?;
    for record in passwords.lines() {
        let mut fields = record.splitn(3, ':');
        let user = fields.next().unwrap_or_default();
        shadow.push_str(user);
        shadow.push_str(":*:");
        shadow.push_str(fields.nth(1).context("Missing account policy")?);
        shadow.push('\n');
    }
    let current = database(target, "group")?;
    settle_groups(&current, &mut groups, &people)?;
    let group = merge_groups(&current, &groups, false);
    let gshadow = merge_groups(&database(target, "gshadow")?, &groups, true);
    let folder = state.join(".luft-import");
    if !folder.try_exists()? {
        fs::DirBuilder::new().mode(0o700).create(&folder)?;
    }
    let info = folder.symlink_metadata()?;
    ensure!(
        info.is_dir()
            && info.uid() == 0
            && info.mode() & 0o077 == 0
            && info.dev() == state.metadata()?.dev(),
        "Unsafe account staging directory"
    );
    let mut file = tempfile::NamedTempFile::new_in(&folder)?;
    file.write_all(passwords.as_bytes())?;
    file.as_file().sync_all()?;
    file.persist(folder.join("shadow"))?;
    save(target, "group", &group)?;
    save(target, "gshadow", &gshadow)?;
    save(target, "shadow", &shadow)?;
    save(target, "passwd", &accounts)?;
    settings::carry(source, target, &people)
}

/// Adds the people to the staged system and gives back where its settings are.
pub(super) fn register(state: &Path, root: &Path) -> Result<PathBuf> {
    ensure!(
        root.canonicalize()? == root
            && root.starts_with(state)
            && root.metadata()?.dev() != state.metadata()?.dev(),
        "Expected a mounted staging image"
    );
    let mut deployments = fs::read_dir(root.join("state/deploy"))?;
    let target = deployments
        .next()
        .context("Missing deployment")??
        .path()
        .join("etc");
    ensure!(
        deployments.next().is_none() && target.canonicalize()? == target,
        "Expected one new deployment"
    );
    let homes = state.join(HOMES);
    ensure!(homes.canonicalize()? == homes, "Unexpected home directory");
    transfer(state, Path::new("/etc"), &target)?;
    Ok(target)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn person(name: &str, id: u32) -> Person {
        Person {
            name: name.to_owned(),
            uid: id,
            gid: id,
            row: String::new(),
        }
    }

    #[test]
    fn groups_take_the_numbers_of_the_new_system() {
        let people = [person("mira", 1000)];
        let old = "wheel:x:10:mira\nlibvirt:x:980:mira\ndocker:x:975:mira\nmira:x:1000:\n";
        let new = "wheel:x:10:\nlibvirt:x:971:root\nsshd:x:975:\n";
        let mut groups = groups(old, &people).unwrap();
        settle_groups(new, &mut groups, &people).unwrap();
        assert_eq!(
            merge_groups(new, &groups, false).as_str(),
            "wheel:x:10:mira\nlibvirt:x:971:root,mira\nsshd:x:975:\ndocker:x:999:mira\nmira:x:1000:\n"
        );
    }

    #[test]
    fn a_primary_group_keeps_its_number() {
        let people = [person("mira", 1000)];
        let mut groups = groups("mira:x:1000:\n", &people).unwrap();
        assert!(settle_groups("other:x:1000:\n", &mut groups, &people).is_err());
    }
}
