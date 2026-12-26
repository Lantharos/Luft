use std::fs;
use std::path::Path;
use std::process::Command;

use anyhow::{Error, Result, ensure};
use sushi::ipc::control::{self, Command as Splash};

use super::ticket::{self, Phase, Ticket};
use crate::offline::{cleanup, mounted};

/// Why the upgrade didn't start, for the login screen.
pub const REASON: &str = "/run/luft-upgrade-stopped";
const NOTICE: &str = "/run/luft-upgrade-notice";
const CHARGER: &str = "title Connect the charger\n\
    line The upgrade can’t run on battery.\n";
const LATER: &str = "footer Press Enter once it’s connected, or L to upgrade later.\nkey l\n";
const WAIT: &str = "footer Press Enter once it’s connected.\n";

/// Asks for the charger until it's connected. Gives back whether the upgrade goes on, which they
/// can only refuse while it's `optional`.
pub(super) fn power(optional: bool) -> Result<bool> {
    while !luft_meet::resize::external_power()? {
        let footer = if optional { LATER } else { WAIT };
        fs::write(NOTICE, format!("{CHARGER}{footer}"))?;
        let reply = control::send_and_wait(&Splash::ShowNotice(NOTICE.into()))?;
        if reply == "key l" {
            return Ok(false);
        }
        ensure!(reply == "ok", "Connect the charger before upgrading");
    }
    Ok(true)
}

/// Whether nothing on the drive has moved yet, so that the computer can start without the upgrade.
/// The journal is there from before the first block moves until every home has.
pub(super) fn untouched(efi: &Path, enrollment: &[u8]) -> Result<bool> {
    if mounted(efi, true, |journal| Ok(journal.try_exists()?))? {
        return Ok(false);
    }
    let ticket = Ticket::peek(enrollment)?;
    if ticket.phase != Phase::Move || !ticket.encrypts() {
        return Ok(ticket.phase == Phase::Move);
    }
    let system = ticket.partition(false)?;
    super::wait(&system)?;
    let kind = Command::new("/usr/bin/blkid")
        .args(["-p", "-s", "TYPE", "-o", "value"])
        .arg(system)
        .output()?;
    Ok(kind.stdout == b"btrfs\n")
}

pub(super) fn cancel(efi: &Path, reason: Option<&Error>) -> Result<()> {
    if let Some(reason) = reason {
        eprintln!("Starting without the upgrade: {reason:#}");
        fs::write(REASON, format!("{reason:#}"))?;
    }
    if let Err(error) = super::forget() {
        eprintln!("{error:#}");
    }
    mounted(efi, false, |journal| {
        cleanup(journal)?;
        ticket::remove(journal)
    })
}
