use std::fs::{self, File};
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::{Result, ensure};
use luft_sign_in_wire::{Admission, Secret as Grant};
use serde::{Deserialize, Serialize};

use super::{Account, DiskKeys, PRIVATE, Secret, account, home, layout, paths, startup};
use crate::disk::login::account::{DIRECTORY, private_dir};
use crate::disk::login::partition::device_fast;
use crate::disk::login::requirements::policy;
use crate::system::secrets::passbox;

#[derive(Serialize, Deserialize)]
struct Failures {
    count: u32,
    boot: String,
    uptime: u64,
    wall: u64,
}

impl Failures {
    fn now(count: u32) -> Result<Self> {
        let mut time = libc::timespec {
            tv_sec: 0,
            tv_nsec: 0,
        };
        ensure!(
            unsafe { libc::clock_gettime(libc::CLOCK_BOOTTIME, &mut time) } == 0,
            "Clock unavailable"
        );
        Ok(Self {
            count,
            boot: fs::read_to_string("/proc/sys/kernel/random/boot_id")?,
            uptime: time.tv_sec.try_into()?,
            wall: SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs(),
        })
    }

    fn remaining(&self, now: &Self) -> u64 {
        let delay = match self.count {
            0..=4 => 0,
            5 => 30,
            6 => 60,
            7 => 300,
            _ => 900,
        };
        let elapsed = if self.boot == now.boot {
            now.uptime.saturating_sub(self.uptime)
        } else {
            now.wall.saturating_sub(self.wall).max(now.uptime)
        };
        u64::saturating_sub(delay, elapsed)
    }
}

impl Account {
    fn failures(&self, remote: bool) -> Result<PathBuf> {
        let dir = Path::new(if self.trusted_startup {
            PRIVATE
        } else {
            DIRECTORY
        });
        private_dir(dir)?;
        let kind = if remote {
            "remote-failures"
        } else {
            "failures"
        };
        Ok(dir.join(format!("{}.{kind}", self.id)))
    }

    pub(in crate::disk::login) fn clear_failures(&self) -> Result<()> {
        self.clear(false)?;
        self.clear(true)
    }

    fn clear(&self, remote: bool) -> Result<()> {
        let file = self.failures(remote)?;
        if file.try_exists()? {
            fs::remove_file(&file)?;
            File::open(file.parent().unwrap())?.sync_all()?;
        }
        Ok(())
    }
}

fn attempt(
    owner: &Account,
    remote: bool,
    check: impl FnOnce() -> Result<Admission>,
) -> Result<Admission> {
    let file = owner.failures(remote)?;
    let previous = if file.try_exists()? {
        let input = File::options()
            .read(true)
            .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
            .open(&file)?;
        let info = input.metadata()?;
        ensure!(
            info.is_file() && info.uid() == 0 && info.len() <= 512,
            "Invalid password delay"
        );
        let state: Failures = serde_json::from_reader(input)?;
        let wait = state.remaining(&Failures::now(0)?);
        if wait > 0 {
            return Ok(Admission::Wait(wait));
        }
        state.count
    } else {
        0
    };
    let result = check()?;
    if result == Admission::Denied {
        let state = Failures::now(previous.saturating_add(1))?;
        paths::write_private(&file, &serde_json::to_vec(&state)?)?;
        File::open(file.parent().unwrap())?.sync_all()?;
    } else if previous > 0 {
        owner.clear(remote)?;
    }
    Ok(result)
}

fn verify(owner: &Account, password: &Secret) -> Result<Admission> {
    owner.verify()?;
    Ok(if owner.verify_password(password)? {
        File::open(owner.verifier())?.set_modified(SystemTime::now())?;
        Admission::Ready
    } else {
        Admission::Denied
    })
}

pub(in crate::disk::login) fn authenticate(
    user: &str,
    password: &Secret,
    recovery: Option<&Secret>,
    remote: bool,
) -> Result<Admission> {
    let _lock = layout::wait_claim()?;
    let owner = Account::named(user)?;
    let partition = device_fast()?;
    let mounted = home::machine_mounted(&partition)?;
    if let Some(phrase) = recovery {
        let access = owner.access(&partition, phrase)?;
        return home::with_access(&partition, &access, || {
            policy::resume(&partition)?;
            let current = Account::named(user)?;
            attempt(&current, remote, || verify(&current, password))
        });
    }
    if owner.pending(DIRECTORY)? {
        return Ok(Admission::Denied);
    }
    if !mounted && owner.trusted_startup {
        ensure!(startup::verified(&partition)?, "Recovery required");
        home::mount_prepared()?;
    }
    attempt(&owner, remote, || {
        if mounted || owner.trusted_startup {
            return verify(&owner, password);
        }
        let seed = passbox::account_key(password, owner.id.as_bytes())?;
        let keys = DiskKeys::from_seed(&owner.id, &seed, "password")?;
        let Some(access) = account::Access::password(&partition, &owner.id, &keys.machine)? else {
            return Ok(Admission::Denied);
        };
        home::with_access_until(
            &partition,
            &access,
            |answer| remote || *answer == Admission::Denied,
            || {
                if verify(&owner, password)? == Admission::Ready {
                    Ok(Admission::Derived(Grant::copy_of(seed.bytes())))
                } else {
                    Ok(Admission::Denied)
                }
            },
        )
    })
}
