use std::ffi::CStr;
use std::fs::{self, File};
use std::io::ErrorKind;
use std::mem::MaybeUninit;
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_identity::accounts::database;
use luft_sign_in_wire::SETTLED;
use rustix::fs::{FlockOperation, fcntl_lock, inotify};
use serde::{Deserialize, Serialize};

use super::policy::{FOLDERS, PolicyFiles};
use super::restore::{Restore, passwords, rows};
use crate::disk::login::account::{Account, PRIVATE};
use crate::disk::login::people::{provision, retirement};
use crate::paths;

const ETC: &str = "/etc";
const FILES: [&CStr; 3] = [c"passwd", c"shadow", c"group"];
const SAVED: &str = "/run/trustd/machine/accounts/.databases";
const RESTART: &[u8] = b"restart";
const PEOPLE: std::ops::Range<u32> = 1000..60000;

#[derive(Serialize, Deserialize, PartialEq, Debug)]
pub(super) struct Databases {
    pub(super) passwd: String,
    pub(super) shadow: String,
    pub(super) group: String,
    pub(super) policy: PolicyFiles,
}

fn lock() -> Result<File> {
    let file = File::options()
        .write(true)
        .create(true)
        .truncate(false)
        .mode(0o600)
        .custom_flags(libc::O_NOFOLLOW)
        .open("/etc/.pwd.lock")?;
    fcntl_lock(&file, FlockOperation::LockExclusive)?;
    Ok(file)
}

impl Databases {
    pub(super) fn current() -> Result<Self> {
        let read = |name| -> Result<String> { Ok(database(Path::new(ETC), name)?.to_string()) };
        Ok(Self {
            passwd: read("passwd")?,
            shadow: read("shadow")?,
            group: read("group")?,
            policy: PolicyFiles::current()?,
        })
    }

    fn saved() -> Result<Self> {
        let saved = fs::read(SAVED).context("Missing account databases")?;
        Ok(serde_json::from_slice(&saved)?)
    }

    fn save(&self) -> Result<()> {
        paths::write_private(Path::new(SAVED), &serde_json::to_vec(self)?)?;
        File::open(PRIVATE)?.sync_all()?;
        Ok(())
    }

    fn replace(&self, current: &Self) -> Result<bool> {
        let mut changed = false;
        for (name, wanted, found) in [
            ("passwd", &self.passwd, &current.passwd),
            ("shadow", &self.shadow, &current.shadow),
            ("group", &self.group, &current.group),
        ] {
            if wanted != found {
                eprintln!("Undoing changes made to /etc/{name} while storage was locked");
                paths::rewrite(&Path::new(ETC).join(name), wanted.as_bytes())?;
                changed = true;
            }
        }
        Ok(changed)
    }

    pub(super) fn find(&self, account: &Account) -> Result<()> {
        let mut entries = rows(&self.passwd, 7)
            .filter(|row| row.name() == account.user || row.id() == Some(account.uid));
        let row = entries.next().context("Missing account")?;
        ensure!(
            row.name() == account.user
                && row.id() == Some(account.uid)
                && row.fields[3].parse() == Ok(account.gid)
                && entries.next().is_none(),
            "Conflicting account identity"
        );
        Ok(())
    }

    pub(super) fn has_password(&self, user: &str) -> bool {
        passwords(&self.shadow).any(|(name, rest)| name == user && !rest.starts_with("*:"))
    }
}

fn settled() -> Result<bool> {
    match fs::read(SETTLED) {
        Ok(state) => {
            ensure!(state != RESTART, "Restart to finish restoring the accounts");
            Ok(true)
        }
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error.into()),
    }
}

/// Undoes what happened to the accounts in `/etc` while storage was locked, once after each
/// start. Says whether there was anything to undo.
pub(in crate::disk::login) fn settle() -> Result<bool> {
    if settled()? || crate::disk::in_initrd()? {
        return Ok(false);
    }
    let _lock = lock()?;
    let saved = Databases::saved()?;
    let current = Databases::current()?;
    let arriving = provision::pending_owner()?.map(|account| account.user);
    let abandoned = provision::adding()?.filter(|_| arriving.is_none());
    let restored = Restore {
        saved: &saved,
        current: &current,
        arriving: arriving.as_deref(),
        abandoned: abandoned.as_deref(),
    }
    .databases();
    let changed = restored.replace(&current)?;
    restored.policy.replace(&current.policy)?;
    if restored != saved {
        restored.save()?;
    }
    if abandoned.is_some() {
        provision::added()?;
    }
    let restart = changed && retirement::has_process(|uid| PEOPLE.contains(&uid));
    paths::ensure_private(paths::RUNTIME)?;
    paths::write_private(Path::new(SETTLED), if restart { RESTART } else { b"" })?;
    settled()?;
    Ok(changed)
}

/// Saves the accounts on the way to registering someone.
pub(in crate::disk::login) fn record() -> Result<()> {
    if Path::new(SAVED).try_exists()? {
        settle()?;
    }
    let _lock = lock()?;
    Databases::current()?.save()
}

/// Saves the accounts and the policy each time the running system changes them.
pub fn follow() -> Result<()> {
    let watcher = inotify::init(inotify::CreateFlags::CLOEXEC)?;
    let changes = inotify::WatchFlags::MOVED_TO | inotify::WatchFlags::CLOSE_WRITE;
    let removals =
        inotify::WatchFlags::MOVED_FROM | inotify::WatchFlags::DELETE | inotify::WatchFlags::ATTRIB;
    let databases = inotify::add_watch(&watcher, ETC, changes)?;
    for folder in FOLDERS {
        inotify::add_watch(&watcher, folder, changes | removals)?;
    }
    let mut buffer = [MaybeUninit::uninit(); 4096];
    let mut events = inotify::Reader::new(&watcher, &mut buffer);
    loop {
        if let Err(error) = keep() {
            eprintln!("Couldn't keep the changed accounts: {error:#}");
        }
        loop {
            let event = events.next()?;
            let named = |name| event.wd() != databases || FILES.contains(&name);
            if event.file_name().is_none_or(named) {
                break;
            }
        }
    }
}

/// Saves the accounts as they are now, unless someone who has an encrypted home went missing.
pub(in crate::disk::login) fn keep() -> Result<()> {
    if !Path::new(SAVED).try_exists()? || !settled()? {
        return Ok(());
    }
    let _lock = lock()?;
    let current = Databases::current()?;
    if current == Databases::saved()? {
        return Ok(());
    }
    ensure!(
        rows(&current.passwd, 7).any(|row| row.name() == "root" && row.id() == Some(0)),
        "Missing root account"
    );
    let mut people = Vec::new();
    super::visit(Path::new(PRIVATE), |account| people.push(account))?;
    for account in &people {
        current.find(account)?;
    }
    current.save()
}

pub(super) fn withhold_password(user: &str) -> Result<()> {
    let _lock = lock()?;
    let shadow = database(Path::new(ETC), "shadow")?;
    let mut withheld = String::with_capacity(shadow.len());
    for line in shadow.lines() {
        match line.splitn(3, ':').collect::<Vec<_>>()[..] {
            [name, _, aging] if name == user => withheld += &format!("{name}:*:{aging}"),
            _ => withheld += line,
        }
        withheld.push('\n');
    }
    paths::rewrite(&Path::new(ETC).join("shadow"), withheld.as_bytes())?;
    Ok(())
}
