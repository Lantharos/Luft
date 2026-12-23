use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt};
use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_identity::accounts::database;
use zeroize::Zeroizing;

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

fn groups(
    source: &str,
    people: &BTreeSet<&str>,
    primary: &BTreeSet<u32>,
) -> Result<BTreeMap<String, (u32, String)>> {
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
            .filter(|user| people.contains(user))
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

fn merge_groups(
    current: &str,
    selected: &BTreeMap<String, (u32, String)>,
    shadow: bool,
) -> Result<Zeroizing<String>> {
    let mut remaining = selected.clone();
    let mut output = Zeroizing::new(String::new());
    for row in current.lines() {
        let [name, _, third, members]: [&str; 4] = row
            .split(':')
            .collect::<Vec<_>>()
            .try_into()
            .ok()
            .context("Invalid group record")?;
        output.push_str(row);
        if let Some((gid, users)) = remaining.remove(name) {
            ensure!(
                shadow || third.parse::<u32>()? == gid,
                "Different group ID for {name}"
            );
            if !users.is_empty() && !members.is_empty() {
                output.push(',');
            }
            output.push_str(&users);
        } else if !shadow {
            let id = third.parse::<u32>()?;
            ensure!(
                !selected.values().any(|(gid, _)| *gid == id),
                "Conflicting group ID"
            );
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
    Ok(output)
}

fn transfer(state: &Path, source: &Path, target: &Path, homes: &Path) -> Result<()> {
    let old = database(source, "passwd")?;
    let mut accounts = database(target, "passwd")?;
    let mut directory = fs::read_dir(homes)?
        .map(|entry| entry.map(|entry| entry.file_name()))
        .collect::<std::io::Result<BTreeSet<_>>>()?;
    ensure!(
        (1..=15).contains(&directory.len()),
        "Expected one to fifteen existing homes"
    );
    let mut people = BTreeSet::new();
    let mut primary = BTreeSet::new();
    for row in old.lines() {
        let [user, credential, id, group, _, home, _]: [&str; 7] = row
            .split(':')
            .collect::<Vec<_>>()
            .try_into()
            .ok()
            .context("Invalid account")?;
        let uid = id.parse::<u32>()?;
        if uid < 1000 || uid == 65534 {
            continue;
        }
        let gid = group.parse::<u32>()?;
        ensure!(
            credential == "x"
                && people.insert(user)
                && directory.remove(std::ffi::OsStr::new(user)),
            "Missing or duplicate home for {user}"
        );
        let info = homes.join(user).symlink_metadata()?;
        ensure!(
            info.is_dir()
                && info.uid() == uid
                && info.gid() == gid
                && (home == format!("/var/home/{user}") || home == format!("/home/{user}")),
            "Unexpected home for {user}"
        );
        ensure!(
            accounts.lines().all(|line| {
                let mut fields = line.split(':');
                fields.next() != Some(user)
                    && fields.nth(1).and_then(|id| id.parse::<u32>().ok()) != Some(uid)
            }),
            "Account conflict for {user}"
        );
        primary.insert(group.parse()?);
        accounts.push_str(row);
        accounts.push('\n');
    }
    ensure!(directory.is_empty(), "Unclaimed home directory");
    let mut shadow = database(target, "shadow")?;
    let source_shadow = database(source, "shadow")?;
    let mut private = Zeroizing::new(String::new());
    for user in &people {
        let matches = |row: &&str| row.split(':').next() == Some(*user);
        let mut records = source_shadow.lines().filter(matches);
        let record = records.next().context("Missing local password")?;
        ensure!(
            records.next().is_none() && !shadow.lines().any(|line| matches(&line)),
            "Conflicting password record"
        );
        ensure!(
            record
                .split(':')
                .nth(1)
                .is_some_and(|hash| hash.starts_with('$')),
            "A local password is required for {user}"
        );
        private.push_str(record);
        private.push('\n');
        let mut fields = record.splitn(3, ':');
        fields.next();
        fields.next();
        shadow.push_str(user);
        shadow.push_str(":*:");
        shadow.push_str(fields.next().context("Missing account policy")?);
        shadow.push('\n');
    }
    let selected = groups(&database(source, "group")?, &people, &primary)?;
    let group = merge_groups(&database(target, "group")?, &selected, false)?;
    let gshadow = merge_groups(&database(target, "gshadow")?, &selected, true)?;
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
    file.write_all(private.as_bytes())?;
    file.as_file().sync_all()?;
    file.persist(folder.join("shadow"))?;
    save(target, "group", &group)?;
    save(target, "gshadow", &gshadow)?;
    save(target, "shadow", &shadow)?;
    save(target, "passwd", &accounts)
}

pub(super) fn register(state: &Path, root: &Path) -> Result<()> {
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
    let homes = state.join("state/os/default/var/home");
    ensure!(homes.canonicalize()? == homes, "Unexpected home directory");
    transfer(state, Path::new("/etc"), &target, &homes)
}
