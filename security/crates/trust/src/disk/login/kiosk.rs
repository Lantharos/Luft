use std::fs::DirBuilder;
use std::os::unix::fs::{DirBuilderExt, chown};
use std::path::{Path, PathBuf};

use anyhow::{Result, ensure};
use luft_policy::Policy;
use rustix::mount::mount_bind;

use super::account::{local, mount_point};
use super::partition::device;
use super::people::identity;
use super::storage::{self, attach_storage};
use crate::disk::unlock::startup;
use crate::disk::{home, layout};
use crate::system::host::blocks;
use crate::system::host::command::Tool;

const PEOPLE: u32 = 1000;

pub fn open_for_kiosk() -> Result<()> {
    let _lock = layout::wait_claim()?;
    let partition = device()?;
    let mounted = home::machine_mounted(&partition)?;
    if !mounted {
        ensure!(
            startup::verified(&partition)?,
            "This computer's storage opens when someone signs in"
        );
        home::mount_prepared()?;
    }
    let attached = identity::settle()
        .and_then(|_| attach_storage())
        .and_then(|()| attach_home());
    if attached.is_err() && !mounted {
        Tool::new("umount").arg(home::STATE).status()?;
    }
    attached?;
    storage::activate();
    Ok(())
}

fn attach_home() -> Result<()> {
    let policy = Policy::load();
    let Some((name, _)) = policy.kiosk.running() else {
        return Ok(());
    };
    let (uid, gid) = local(name)?;
    ensure!(uid < PEOPLE, "The kiosk needs an account of its own");
    let target = format!("/var/home/{name}");
    if blocks::mount_at(&target).is_some() {
        return Ok(());
    }
    let backing = storage::source(&target);
    if !backing.try_exists()? {
        DirBuilder::new()
            .mode(0o700)
            .recursive(true)
            .create(&backing)?;
        chown(&backing, Some(uid), Some(gid))?;
    }
    mount_point(Path::new(&target))?;
    mount_bind(&backing, target.as_str())?;
    storage::relabel(&[PathBuf::from(target)])
}
