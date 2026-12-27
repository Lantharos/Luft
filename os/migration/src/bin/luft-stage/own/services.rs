use std::collections::{BTreeMap, BTreeSet};
use std::ffi::OsString;
use std::fs;
use std::io;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result, ensure};

use super::{Brought, entries};

const LUFTS: &str = "usr/lib/systemd/system";
const SYSTEM: &str = "etc/systemd/system";
const UNITS: &str = "usrlocal/lib/systemd/system";
const ACCOUNTS: &str = "usrlocal/lib/sysusers.d/brought-along.conf";
const KINDS: [&str; 7] = [
    "automount",
    "mount",
    "path",
    "service",
    "socket",
    "target",
    "timer",
];
const PULLING_IN: [&str; 2] = ["wants", "requires"];
const SYSTEM_IDS: std::ops::Range<u32> = 1..1000;

/// The units someone wrote by hand or turned on, which work from `/usr/local` as they do from
/// `/etc`.
#[derive(Debug, Default)]
pub(super) struct Services {
    /// Units and the files that add to them, below the folder with the units.
    pub files: BTreeSet<PathBuf>,
    /// The links that turn units on, with the unit each is for.
    links: BTreeMap<PathBuf, OsString>,
    accounts: BTreeSet<String>,
}

fn is_unit(path: &Path) -> bool {
    path.extension()
        .is_some_and(|kind| KINDS.iter().any(|known| kind == *known))
}

/// The accounts a unit runs as.
fn accounts(unit: &str) -> impl Iterator<Item = &str> {
    unit.lines()
        .filter_map(|line| line.trim().split_once('='))
        .filter(|(setting, _)| matches!(setting.trim(), "User" | "Group" | "SupplementaryGroups"))
        .flat_map(|(_, names)| names.split_whitespace())
}

/// The numbers someone gave accounts of their own, as sysusers.d writes them, with the groups they
/// are in.
struct Accounts {
    rows: BTreeMap<String, String>,
    /// Those whose number, or whose group's, the new system has for another one.
    taken: BTreeSet<String>,
}

fn numbers(database: &str) -> impl Iterator<Item = (&str, u32, Vec<&str>)> {
    database.lines().filter_map(|row| {
        let fields: Vec<_> = row.split(':').collect();
        Some((fields[0], fields.get(2)?.parse().ok()?, fields))
    })
}

fn named(database: &str, id: u32) -> Option<&str> {
    numbers(database)
        .find(|(_, known, _)| *known == id)
        .map(|(name, ..)| name)
}

impl Accounts {
    fn read(etc: &Path, next: &Path) -> Result<Self> {
        let read = |folder: &Path, name: &str| fs::read_to_string(folder.join(name));
        let both = |name| -> io::Result<_> { Ok((read(etc, name)?, read(next, name)?)) };
        Ok(Self::compare(&[both("group")?, both("passwd")?]))
    }

    /// Takes the groups and then the people, each as they are and as the new system has them.
    fn compare(databases: &[(String, String); 2]) -> Self {
        let (their_groups, luft_groups) = &databases[0];
        let mut read = Self {
            rows: BTreeMap::new(),
            taken: BTreeSet::new(),
        };
        for (theirs, lufts) in databases {
            for (name, id, fields) in numbers(theirs) {
                if !SYSTEM_IDS.contains(&id) || numbers(lufts).any(|(known, ..)| known == name) {
                    continue;
                }
                if named(lufts, id).is_some() {
                    read.taken.insert(name.to_owned());
                }
                let row = match fields[..] {
                    [_, _, _, group, comment, home, shell] => {
                        let mut row =
                            format!("u {name} {id}:{group} \"{comment}\" {home} {shell}\n");
                        for (known, number, members) in numbers(their_groups) {
                            let first = group.parse() == Ok(number);
                            let member = members[3].split(',').any(|member| member == name);
                            if !first && !member {
                                continue;
                            }
                            let lufts = numbers(luft_groups)
                                .find(|(luft, ..)| *luft == known)
                                .map(|(_, number, _)| number);
                            let moved = lufts.is_some_and(|luft| luft != number);
                            if read.taken.contains(known) || first && moved {
                                read.taken.insert(name.to_owned());
                            }
                            if known != name && lufts.is_none() {
                                row.push_str(&format!("g {known} {number}\n"));
                            }
                            if member && !first {
                                row.push_str(&format!("m {name} {known}\n"));
                            }
                        }
                        row
                    }
                    _ => format!("g {name} {id}\n"),
                };
                read.rows.entry(name.to_owned()).or_default().push_str(&row);
            }
        }
        read
    }
}

impl Services {
    /// Finds them in `etc`, going by what the system in `image` has of its own and by the accounts
    /// that are in `next`.
    pub(super) fn find(etc: &Path, image: &Path, next: &Path, var: &Path) -> Result<Self> {
        Self::with(&Accounts::read(etc, next)?, etc, image, var)
    }

    /// Whether a unit, or a link that turns one on, comes along.
    pub(super) fn bring(&self, unit: &Path) -> bool {
        self.files.contains(unit) || self.links.contains_key(unit)
    }

    /// Whether anything in a folder comes along.
    pub(super) fn bring_from(&self, folder: &Path) -> bool {
        let mut brought = self.files.iter().chain(self.links.keys());
        brought.any(|unit| unit.starts_with(folder))
    }

    fn with(theirs: &Accounts, etc: &Path, image: &Path, var: &Path) -> Result<Self> {
        let folder = etc.join("systemd/system");
        let came = |own: &str, name: &Path| image.join(own).join(name).symlink_metadata().is_ok();
        let mut found = Self::default();
        let mut names = BTreeSet::new();
        for unit in entries(&folder)? {
            let name = unit.file_name().context("Units have a name")?;
            let lufts = [LUFTS, SYSTEM].iter().any(|own| came(own, name.as_ref()));
            if lufts || !is_unit(&unit) || !unit.symlink_metadata()?.is_file() {
                continue;
            }
            let text = String::from_utf8_lossy(&fs::read(&unit)?).into_owned();
            if accounts(&text).any(|account| theirs.taken.contains(account)) {
                continue;
            }
            found.accounts.extend(
                accounts(&text)
                    .filter_map(|account| theirs.rows.get(account))
                    .cloned(),
            );
            names.insert(name.to_owned());
            found.files.insert(name.into());
            for addition in entries(&unit.with_added_extension("d"))? {
                if addition.is_file() {
                    found
                        .files
                        .insert(addition.strip_prefix(&folder)?.to_owned());
                }
            }
        }
        let installed = entries(&var.join(UNITS))?;
        names.extend(
            installed
                .iter()
                .filter(|unit| is_unit(unit))
                .filter_map(|unit| Some(unit.file_name()?.to_owned())),
        );
        for target in entries(&folder)? {
            let pulls_in = target
                .extension()
                .is_some_and(|kind| PULLING_IN.iter().any(|known| kind == *known));
            if !pulls_in {
                continue;
            }
            for path in entries(&target)? {
                let link = path.strip_prefix(&folder)?;
                if came(SYSTEM, link) {
                    continue;
                }
                let unit = fs::read_link(&path)
                    .ok()
                    .and_then(|unit| Some(unit.file_name()?.to_owned()))
                    .filter(|unit| names.contains(unit) || came(LUFTS, unit.as_ref()));
                if let Some(unit) = unit {
                    found.links.insert(link.to_owned(), unit);
                }
            }
        }
        Ok(found)
    }

    fn place(&self, etc: &Path, brought: &mut Brought) -> Result<()> {
        let units = Path::new(UNITS);
        for file in &self.files {
            println!("Bringing {} along", file.display());
            let target = brought.place(&units.join(file))?;
            ensure!(
                Command::new("/usr/bin/cp")
                    .arg("-aT")
                    .arg(etc.join("systemd/system").join(file))
                    .arg(&target)
                    .status()?
                    .success(),
                "Could not copy a service"
            );
        }
        for (link, unit) in &self.links {
            let link = units.join(link);
            if brought.var.join(&link).symlink_metadata().is_err() {
                symlink(Path::new("..").join(unit), brought.place(&link)?)?;
            }
        }
        if !self.accounts.is_empty() {
            fs::write(
                brought.place(ACCOUNTS.as_ref())?,
                self.accounts.iter().map(String::as_str).collect::<String>(),
            )?;
        }
        Ok(())
    }
}

pub(super) fn carry(image: &Path, next: &Path, brought: &mut Brought) -> Result<()> {
    let etc = Path::new("/etc");
    Services::find(etc, image, next, &brought.var)?.place(etc, brought)
}

#[cfg(test)]
mod tests {
    use super::super::take_back;
    use super::*;

    #[test]
    fn hand_written_services_go_on_from_usr_local() {
        let [settings, image, state] = [(); 3].map(|()| tempfile::tempdir().unwrap());
        let etc = settings.path();
        let mut brought = Brought::begin(state.path()).unwrap();
        let local = brought.var.join(UNITS);
        let turned_on = |units: &Path| -> Vec<_> {
            entries(&units.join("multi-user.target.wants"))
                .unwrap()
                .iter()
                .map(|link| link.file_name().unwrap().to_owned())
                .collect()
        };
        let units = etc.join("systemd/system");
        fs::create_dir_all(units.join("multi-user.target.wants")).unwrap();
        fs::create_dir_all(units.join("notes.service.d")).unwrap();
        let write = |path: &Path, text: &str| fs::write(path, text).unwrap();
        fs::create_dir_all(image.path().join(LUFTS)).unwrap();
        for name in ["cups", "sshd"] {
            write(
                &image.path().join(LUFTS).join(format!("{name}.service")),
                "",
            );
        }
        let lufts = image.path().join(SYSTEM).join("multi-user.target.wants");
        for (links, unit) in [
            (lufts, "/usr/lib/systemd/system/cups.service"),
            (local.join("multi-user.target.wants"), "../own.service"),
        ] {
            fs::create_dir_all(&links).unwrap();
            symlink(unit, links.join(Path::new(unit).file_name().unwrap())).unwrap();
        }
        write(&units.join("cups.service"), "own version");
        write(&units.join("notes.service"), "[Service]\nUser=notes\n");
        write(&local.join("notes.service"), "as installed");
        write(
            &units.join("notes.service.d/more.conf"),
            "[Service]\nNice=5\n",
        );
        write(&units.join("clash.service"), "[Service]\nUser=clash\n");
        write(&units.join("shared.service"), "[Service]\nUser=shared\n");
        for name in ["notes", "clash", "cups", "sshd"] {
            let unit = format!("/etc/systemd/system/{name}.service");
            let link = format!("multi-user.target.wants/{name}.service");
            symlink(unit, units.join(link)).unwrap();
        }
        let accounts = Accounts::compare(
            &[
                (
                    "root:x:0:\nnotes:x:971:\nclash:x:972:\nshared:x:973:mira\n\
                     dialout:x:18:notes\nweb:x:968:notes\n",
                    "root:x:0:\nsshd:x:972:\ncolord:x:973:\nshared:x:974:mira\n\
                     dialout:x:18:\n",
                ),
                (
                    "root:x:0:0::/root:/bin/sh\nnotes:x:970:971:Notes:/var/lib/notes:/sbin/nologin\n\
                     clash:x:972:972::/:/sbin/nologin\nshared:x:969:973::/:/sbin/nologin\n",
                    "root:x:0:0::/root:/bin/sh\nsshd:x:972:972::/:/sbin/nologin\n",
                ),
            ]
            .map(|(theirs, lufts)| (theirs.to_owned(), lufts.to_owned())),
        );

        let services = Services::with(&accounts, etc, image.path(), &brought.var).unwrap();
        assert_eq!(
            services.files,
            ["notes.service", "notes.service.d/more.conf"]
                .map(PathBuf::from)
                .into()
        );
        services.place(etc, &mut brought).unwrap();
        assert_eq!(
            fs::read_to_string(local.join("multi-user.target.wants/notes.service")).unwrap(),
            "[Service]\nUser=notes\n"
        );
        assert_eq!(
            turned_on(&local),
            ["notes.service", "own.service", "sshd.service"]
        );
        assert_eq!(
            fs::read_to_string(brought.var.join(ACCOUNTS)).unwrap(),
            "g notes 971\nu notes 970:971 \"Notes\" /var/lib/notes /sbin/nologin\n\
             m notes dialout\ng web 968\nm notes web\n"
        );

        take_back(state.path()).unwrap();
        assert_eq!(turned_on(&local), ["own.service"]);
        assert_eq!(
            fs::read_to_string(local.join("notes.service")).unwrap(),
            "as installed"
        );
        assert!(!local.join("notes.service.d/more.conf").exists());
        assert!(!brought.var.join(ACCOUNTS).exists());
    }
}
