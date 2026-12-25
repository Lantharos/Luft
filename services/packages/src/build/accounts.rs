use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fs;
use std::os::unix::fs::{MetadataExt, PermissionsExt, lchown};
use std::path::Path;

use anyhow::{Context, Result};
use rustix::fs::{XattrFlags, lgetxattr, lsetxattr};
use rustix::io::Errno;
use walkdir::WalkDir;

const SYSUSERS: &str = "usr/lib/sysusers.d/00-luft-system-packages.conf";
const HELD: &str = "luft-held-";
const CAPABILITIES: &str = "security.capability";
const LARGEST_CAPABILITIES: usize = 24;

/// A line of /etc/passwd or /etc/group.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Entry {
    fields: Vec<String>,
}

impl Entry {
    fn parse(line: &str) -> Option<Self> {
        let fields: Vec<String> = line.split(':').map(str::to_owned).collect();
        (fields.len() >= 4 && fields[2].parse::<u32>().is_ok()).then_some(Self { fields })
    }

    pub fn name(&self) -> &str {
        &self.fields[0]
    }

    pub fn id(&self) -> u32 {
        self.fields[2].parse().unwrap_or_default()
    }

    fn field(&self, index: usize) -> &str {
        self.fields.get(index).map_or("", String::as_str)
    }

    fn line(&self) -> String {
        self.fields.join(":")
    }
}

pub fn read(text: &str) -> Vec<Entry> {
    text.lines().filter_map(Entry::parse).collect()
}

fn load(path: &Path) -> Result<Vec<Entry>> {
    Ok(read(
        &fs::read_to_string(path).with_context(|| format!("Reading {}", path.display()))?,
    ))
}

fn id_of(entries: &[Entry], name: &str) -> Option<u32> {
    entries
        .iter()
        .find(|entry| entry.name() == name)
        .map(Entry::id)
}

/// The users (`u`) or groups (`g`) a build declares, with their IDs.
fn declared(accounts: &str, kind: &str) -> BTreeMap<String, u32> {
    accounts
        .lines()
        .filter_map(|line| {
            let mut fields = line.split_whitespace();
            let (found, name, id) = (fields.next()?, fields.next()?, fields.next()?);
            let id = id.split(':').next()?.parse().ok()?;
            (found == kind).then(|| (name.to_owned(), id))
        })
        .collect()
}

/// Whether the computer has all the users and groups a build declares, with the same IDs.
pub fn agree(accounts: &str) -> bool {
    [("u", "/etc/passwd"), ("g", "/etc/group")]
        .into_iter()
        .all(|(kind, path)| {
            load(Path::new(path)).is_ok_and(|computer| {
                declared(accounts, kind)
                    .iter()
                    .all(|(name, id)| id_of(&computer, name) == Some(*id))
            })
        })
}

/// One of /etc/passwd and /etc/group as the build root gets it: the ones earlier system
/// packages made are renamed, so the packages make them again and the build learns they're
/// still wanted, while their IDs stay taken. Those of the kept build whose packages are in the
/// root already keep their names.
pub struct Database {
    computer: Vec<Entry>,
    seeded: Vec<Entry>,
    kept: BTreeMap<String, u32>,
}

impl Database {
    pub fn new(computer: Vec<Entry>, made: &BTreeSet<String>, kept: BTreeMap<String, u32>) -> Self {
        let seeded = computer
            .iter()
            .map(|entry| {
                let mut entry = entry.clone();
                if made.contains(entry.name()) && !kept.contains_key(entry.name()) {
                    entry.fields[0] = format!("{HELD}{}", entry.id());
                }
                entry
            })
            .collect();
        Self {
            computer,
            seeded,
            kept,
        }
    }

    /// What the packages added, with the ID each has on the computer when an earlier build
    /// made it already, and how IDs in the build root move to get there.
    pub fn added(&self, after: Vec<Entry>) -> (Vec<Entry>, HashMap<u32, u32>) {
        let mut moved = HashMap::new();
        let added = after
            .into_iter()
            .filter(|entry| {
                !entry.name().starts_with(HELD) && id_of(&self.seeded, entry.name()).is_none()
            })
            .map(|mut entry| {
                if let Some(id) = id_of(&self.computer, entry.name())
                    && id != entry.id()
                {
                    moved.insert(entry.id(), id);
                    entry.fields[2] = id.to_string();
                }
                entry
            })
            .collect();
        (added, moved)
    }

    /// Who the packages put into the groups they or the kept build's made, as member and group.
    fn joined(&self, after: &[Entry]) -> Vec<(String, String)> {
        let members = |group: &Entry| -> Vec<String> {
            group
                .field(3)
                .split(',')
                .filter(|member| !member.is_empty())
                .map(str::to_owned)
                .collect()
        };
        let mut joined = Vec::new();
        for group in after {
            let before = self
                .seeded
                .iter()
                .find(|entry| entry.name() == group.name());
            if before.is_some() && !self.kept.contains_key(group.name()) {
                continue;
            }
            let there = before.map(members).unwrap_or_default();
            joined.extend(
                members(group)
                    .into_iter()
                    .filter(|member| !there.contains(member))
                    .map(|member| (member, group.name().to_owned())),
            );
        }
        joined
    }

    fn name_of(&self, id: u32) -> Option<&str> {
        self.computer
            .iter()
            .find(|entry| entry.id() == id)
            .map(Entry::name)
    }
}

fn write(root: &Path, name: &str, lines: impl Iterator<Item = String>) -> Result<()> {
    let path = root.join("etc").join(name);
    let mode = fs::metadata(&path).map(|metadata| metadata.mode() & 0o7777);
    let text: String = lines.map(|line| line + "\n").collect();
    fs::write(&path, text)?;
    if let Ok(mode) = mode {
        fs::set_permissions(&path, fs::Permissions::from_mode(mode))?;
    }
    Ok(())
}

pub struct Seeded {
    users: Database,
    groups: Database,
    kept: BTreeSet<String>,
}

/// Gives the build root the computer's users and groups, without their passwords, so what the
/// packages' scriptlets add gets IDs that are free on the computer. `kept` is what the build it
/// goes on from declares.
pub fn seed(
    root: &Path,
    users: &BTreeSet<String>,
    groups: &BTreeSet<String>,
    kept: &str,
) -> Result<Seeded> {
    let users = Database::new(load(Path::new("/etc/passwd"))?, users, declared(kept, "u"));
    let groups = Database::new(load(Path::new("/etc/group"))?, groups, declared(kept, "g"));
    write(root, "passwd", users.seeded.iter().map(Entry::line))?;
    write(root, "group", groups.seeded.iter().map(Entry::line))?;
    write(
        root,
        "shadow",
        users
            .seeded
            .iter()
            .map(|user| format!("{}:!*:::::::", user.name())),
    )?;
    write(
        root,
        "gshadow",
        groups
            .seeded
            .iter()
            .map(|group| format!("{}:!*::", group.name())),
    )?;
    Ok(Seeded {
        users,
        groups,
        kept: kept.lines().map(str::to_owned).collect(),
    })
}

/// The users and groups the packages made, with the IDs they get on the computer.
pub struct Made {
    users: Vec<Entry>,
    groups: Vec<Entry>,
    members: Vec<(String, String)>,
    uids: HashMap<u32, u32>,
    gids: HashMap<u32, u32>,
}

pub fn collect(root: &Path, seeded: &Seeded) -> Result<Made> {
    let groups = load(&root.join("etc/group"))?;
    let members = seeded.groups.joined(&groups);
    let (groups, gids) = seeded.groups.added(groups);
    let (mut users, uids) = seeded.users.added(load(&root.join("etc/passwd"))?);
    for user in &mut users {
        if let Some(gid) = user.fields[3].parse().ok().and_then(|gid| gids.get(&gid)) {
            user.fields[3] = gid.to_string();
        }
    }
    Ok(Made {
        users,
        groups,
        members,
        uids,
        gids,
    })
}

fn quoted(text: &str) -> String {
    if text.is_empty() {
        "-".to_owned()
    } else {
        format!("\"{}\"", text.replace('"', ""))
    }
}

/// What the packages of the build made, the kept ones included, as lines of sysusers.d in the
/// same order however the build came about.
pub fn sysusers(made: &Made, seeded: &Seeded) -> String {
    let mut lines = seeded.kept.clone();
    for group in &made.groups {
        lines.insert(format!("g {} {}", group.name(), group.id()));
    }
    for user in &made.users {
        let gid: u32 = user.field(3).parse().unwrap_or_default();
        let group = made
            .groups
            .iter()
            .find(|group| group.id() == gid)
            .map(Entry::name)
            .or_else(|| seeded.groups.name_of(gid))
            .map_or_else(|| gid.to_string(), str::to_owned);
        lines.insert(format!(
            "u {} {}:{group} {} {} {}",
            user.name(),
            user.id(),
            quoted(user.field(4)),
            quoted(user.field(5)),
            quoted(user.field(6)),
        ));
    }
    for (member, group) in &made.members {
        lines.insert(format!("m {member} {group}"));
    }
    lines.into_iter().map(|line| line + "\n").collect()
}

/// Declares what the packages made with sysusers.d, so the computer makes the same users and
/// groups with the same IDs.
pub fn declare(stage: &Path, accounts: &str) -> Result<()> {
    if accounts.is_empty() {
        return Ok(());
    }
    let path = stage.join(SYSUSERS);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, accounts).context("Declaring the packages' users and groups")
}

fn capabilities(path: &Path) -> Result<Option<Vec<u8>>> {
    let mut found = vec![0; LARGEST_CAPABILITIES];
    match lgetxattr(path, CAPABILITIES, &mut found) {
        Ok(length) => {
            found.truncate(length);
            Ok(Some(found))
        }
        Err(Errno::NODATA) => Ok(None),
        Err(error) => Err(error).with_context(|| format!("Reading {}", path.display())),
    }
}

/// Moves the files in `upper`, what installing the packages changed in `root`, to the IDs their
/// owners have on the computer. A new owner takes away special modes and capabilities, so they're
/// given back.
pub fn renumber(root: &Path, upper: &Path, made: &Made) -> Result<()> {
    if made.uids.is_empty() && made.gids.is_empty() {
        return Ok(());
    }
    for entry in WalkDir::new(upper) {
        let entry = entry?;
        let metadata = entry.path().symlink_metadata()?;
        let (uid, gid) = (
            made.uids.get(&metadata.uid()),
            made.gids.get(&metadata.gid()),
        );
        if uid.is_none() && gid.is_none() {
            continue;
        }
        let path = root.join(entry.path().strip_prefix(upper)?);
        if metadata.is_symlink() {
            lchown(&path, uid.copied(), gid.copied())?;
            continue;
        }
        let capabilities = capabilities(&path)?;
        lchown(&path, uid.copied(), gid.copied())?;
        fs::set_permissions(&path, fs::Permissions::from_mode(metadata.mode() & 0o7777))?;
        if let Some(capabilities) = capabilities {
            lsetxattr(&path, CAPABILITIES, &capabilities, XattrFlags::empty())?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn database(text: &str, made: &[&str], kept: &str, kind: &str) -> Database {
        Database::new(
            read(text),
            &made.iter().map(|name| (*name).to_owned()).collect(),
            declared(kept, kind),
        )
    }

    #[test]
    fn a_group_made_again_keeps_the_id_it_has_on_the_computer() {
        let groups = database(
            "wheel:x:10:kristof\ndocker:x:975:kristof\n",
            &["docker"],
            "",
            "g",
        );
        assert_eq!(groups.seeded[1].name(), "luft-held-975");
        let (added, moved) = groups.added(read(
            "wheel:x:10:kristof\nluft-held-975:x:975:\ndocker:x:974:\nonepassword:x:973:\n",
        ));
        assert_eq!(
            added.iter().map(Entry::name).collect::<Vec<_>>(),
            ["docker", "onepassword"]
        );
        assert_eq!(added[0].id(), 975);
        assert_eq!(moved, HashMap::from([(974, 975)]));
    }

    #[test]
    fn going_on_from_a_build_declares_the_same_as_building_it_all() {
        let passwd = "root:x:0:0:root:/root:/bin/bash\nqemu:x:107:107:Emulator:/:/sbin/nologin\n";
        let group = "root:x:0:\nqemu:x:107:\ndocker:x:975:kristof\n";
        let accounts =
            "g docker 975\ng qemu 107\nu qemu 107:qemu \"Emulator\" \"/\" \"/sbin/nologin\"\n";
        let build = |kept: &str, passwd_after: &str, group_after: &str| {
            let seeded = Seeded {
                users: database(passwd, &["qemu"], kept, "u"),
                groups: database(group, &["qemu", "docker"], kept, "g"),
                kept: kept.lines().map(str::to_owned).collect(),
            };
            let groups = read(group_after);
            let members = seeded.groups.joined(&groups);
            let made = Made {
                users: seeded.users.added(read(passwd_after)).0,
                groups: seeded.groups.added(groups).0,
                members,
                uids: HashMap::new(),
                gids: HashMap::new(),
            };
            sysusers(&made, &seeded)
        };
        let onto = build(
            accounts,
            &format!("{passwd}tss:x:59:59:TPM:/:/sbin/nologin\n"),
            "root:x:0:\nqemu:x:107:\ndocker:x:975:kristof,qemu\ntss:x:59:\n",
        );
        let anew = build(
            "",
            "root:x:0:0:root:/root:/bin/bash\nluft-held-107:x:107:107::/:\ntss:x:59:59:TPM:/:/sbin/nologin\nqemu:x:972:107:Emulator:/:/sbin/nologin\n",
            "root:x:0:\nluft-held-107:x:107:\nluft-held-975:x:975:kristof\ntss:x:59:\ndocker:x:974:qemu\nqemu:x:973:\n",
        );
        assert_eq!(onto, anew);
        assert_eq!(
            onto,
            "g docker 975\ng qemu 107\ng tss 59\nm qemu docker\n\
             u qemu 107:qemu \"Emulator\" \"/\" \"/sbin/nologin\"\n\
             u tss 59:tss \"TPM\" \"/\" \"/sbin/nologin\"\n"
        );
    }
}
