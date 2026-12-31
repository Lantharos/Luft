mod emptying;
mod erase;
mod machine;
mod renew;

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use anyhow::{Result, ensure};
use luft_storage::unclaimed::{Marker, WaitingFor};

use super::SystemDisk;
use super::layout::TopLevel;
use super::login;
use crate::errors::Unsupported;

pub use erase::erase;
pub use renew::renew;

const PHYSICAL_ROOT: &str = "/sysroot";

fn remove(folder: &Path) -> Result<()> {
    match fs::remove_dir_all(folder) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error.into()),
        _ => Ok(()),
    }
}

/// Ends the installer's part: the next start is the owner's.
pub fn leave_to_owner() -> Result<()> {
    ensure!(
        WaitingFor::running() == Some(WaitingFor::Installer),
        Unsupported("This computer isn't being set up for someone else.".to_owned())
    );
    let top = TopLevel::mount(&SystemDisk::find()?.source)?;
    let marker = Marker::at(top.path());
    marker.keep_chosen(Path::new("/"))?;
    Ok(marker.wait_for(WaitingFor::Owner)?)
}

/// Clears what an earlier try at taking over an unclaimed computer left on its machine partition.
pub(in crate::disk) fn start_over(partition: &Path) -> Result<()> {
    if Marker::at(Path::new(PHYSICAL_ROOT))
        .waiting_for()?
        .is_none()
    {
        return Ok(());
    }
    ensure!(
        partition.canonicalize()? == login::device()?.canonicalize()?,
        "Expected the machine partition next to Luft"
    );
    for records in login::RECORDS {
        remove(Path::new(records))?;
    }
    machine::destroy(partition)
}
