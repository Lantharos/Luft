use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail, ensure};
use luft_identity::accounts::database;
use luft_sign_in_wire::{GATE, Preparation};
use tempfile::NamedTempFile;

use super::Obstacle;
use super::sign_in::ROOT;

pub(super) const HOMES: &str = "state/os/default/var/home";
/// The digests of the keys people wrote down, which outlast a restart before the upgrade.
pub(super) const KEYS: &str = "/var/lib/luft-migration";
const PEOPLE: std::ops::RangeInclusive<u32> = 1000..=65533;
const MOST: usize = 15;
/// What the kiosk service calls the account it makes. Nobody can sign in to it, and it's made again.
const KIOSK: &str = "Kiosk";

pub(super) struct Person {
    pub name: String,
    pub uid: u32,
    pub gid: u32,
    pub row: String,
}

fn person(row: &str) -> Option<(Person, &str)> {
    let [name, _, uid, gid, comment, home, _]: [&str; 7] =
        row.split(':').collect::<Vec<_>>().try_into().ok()?;
    let person = Person {
        name: name.to_owned(),
        uid: uid.parse().ok()?,
        gid: gid.parse().ok()?,
        row: row.to_owned(),
    };
    (PEOPLE.contains(&person.uid) && comment != KIOSK).then_some((person, home))
}

/// Everyone whose home moves with them. Whatever else lies between the homes, such as one that
/// was kept when its account was deleted, stays where it is.
pub(super) fn all(etc: &Path, homes: &Path) -> Result<Vec<Person>> {
    let mut people: Vec<Person> = Vec::new();
    for (person, home) in database(etc, "passwd")?.lines().filter_map(person) {
        let name = &person.name;
        if home != format!("/home/{name}") && home != format!("/var/home/{name}") {
            println!("{name} has no home of their own");
            continue;
        }
        let info = match homes.join(name).symlink_metadata() {
            Err(error) if error.kind() == ErrorKind::NotFound => {
                println!("{name} has no home yet");
                continue;
            }
            info => info?,
        };
        ensure!(
            info.is_dir() && info.uid() == person.uid,
            "The home of {name} belongs to someone else"
        );
        ensure!(
            people
                .iter()
                .all(|other| other.name != person.name && other.uid != person.uid),
            "{name} shares an account"
        );
        people.push(person);
    }
    ensure!(
        (1..=MOST).contains(&people.len()),
        "Expected one to fifteen homes"
    );
    Ok(people)
}

pub(super) fn running() -> Result<Vec<Person>> {
    all(Path::new("/etc"), &Path::new(ROOT).join(HOMES))
}

fn record(user: &str) -> PathBuf {
    Path::new(KEYS).join(format!("key-{user}"))
}

pub(super) struct Keys {
    pub saved: BTreeMap<String, [u8; 32]>,
    pub missing: Vec<String>,
}

pub(super) fn keys() -> Result<Keys> {
    let mut keys = Keys {
        saved: BTreeMap::new(),
        missing: Vec::new(),
    };
    for person in running()? {
        let path = record(&person.name);
        if !path.try_exists()? {
            keys.missing.push(person.name);
            continue;
        }
        let digest = fs::read(path)?
            .try_into()
            .ok()
            .context("Invalid personal key record")?;
        ensure!(
            !keys.saved.values().any(|key| key == &digest),
            "Duplicate personal key"
        );
        keys.saved.insert(person.name, digest);
    }
    Ok(keys)
}

pub(super) fn register(user: &str, key: Option<[u8; 32]>) -> Result<Preparation> {
    let lock = File::open(GATE)?;
    lock.try_lock()?;
    if !running()?.iter().any(|person| person.name == user) {
        bail!(Obstacle::Unsupported);
    }
    if let Some(digest) = key {
        let path = record(user);
        if path.try_exists()? {
            if fs::read(path)? != digest {
                return Ok(Preparation::WrongKey);
            }
        } else {
            let mut file = NamedTempFile::new_in(KEYS)?;
            file.write_all(&digest)?;
            file.as_file().sync_all()?;
            file.persist(path)?;
            File::open(KEYS)?.sync_all()?;
        }
    }
    let keys = keys()?;
    if keys.missing.iter().any(|name| name == user) {
        return Ok(Preparation::Personal);
    }
    if keys.missing.is_empty() {
        return Ok(Preparation::Enrolled);
    }
    println!("Waiting for a key from {}", keys.missing.join(", "));
    Ok(Preparation::Waiting(keys.missing))
}

/// Has someone save another key, because they lost the one they had.
pub(super) fn forget(user: &str) -> Result<Preparation> {
    let lock = File::open(GATE)?;
    lock.try_lock()?;
    let path = record(user);
    if path.try_exists()? {
        fs::remove_file(path)?;
        File::open(KEYS)?.sync_all()?;
    }
    Ok(Preparation::Personal)
}
