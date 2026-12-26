use std::path::Path;

use anyhow::{Context, Result, ensure};
use luft_i18n::t;
use luft_installer_contract::Regional;
use luft_meet::resize::STATE_TYPE;
use luft_storage::unclaimed::Marker;

use crate::L10N;
use crate::install::Account;
use crate::install::configure::account::people;
use crate::install::configure::deployment::Deployment;
use crate::install::configure::{handoff, networks, regional};
use crate::system::accounts::uid_of;
use crate::system::command::Tool;
use crate::system::mount::Mounted;

const PHYSICAL_ROOT: &str = "/sysroot";
const HOST_SECRET: &str = "lib/systemd/credential.secret";

fn system_partition() -> Result<String> {
    let source = Tool::new("findmnt")
        .args(["--noheadings", "--nofsroot", "--output", "SOURCE"])
        .arg(PHYSICAL_ROOT)
        .output()?;
    Ok(source.trim().to_owned())
}

/// The partition for people's homes, which comes right after Luft's.
fn state_partition(system: &str) -> Result<String> {
    let drive = Tool::new("lsblk")
        .args(["--noheadings", "--nodeps", "--paths", "--output", "PKNAME"])
        .arg(system)
        .output()?;
    let listing = Tool::new("lsblk")
        .args(["--list", "--noheadings", "--paths", "--sort", "START"])
        .args(["--output", "PATH,PARTTYPE"])
        .arg(drive.trim())
        .output()?;
    listing
        .lines()
        .filter_map(|line| line.trim().split_once(char::is_whitespace))
        .skip_while(|(path, _)| *path != system)
        .nth(1)
        .filter(|(_, kind)| kind.trim().eq_ignore_ascii_case(STATE_TYPE))
        .map(|(path, _)| path.to_owned())
        .with_context(|| t!(L10N, "installer-no-data"))
}

pub fn prepare_setup() -> Result<()> {
    handoff::start_setup(&Deployment::running())
}

/// Ends the part of whoever installed Luft for someone else: the next start is the owner's.
pub fn leave_to_owner() -> Result<()> {
    Tool::new("trustctl")
        .args(["system-disk", "leave-to-owner"])
        .run()
}

/// Finishes installing for the owner, as the last part of an install would. Until the marker goes,
/// each start begins with a computer nobody owns, so a claim that stops partway leaves nothing. Once
/// it's gone, asking again until the restart changes nothing.
pub fn claim(regional: &Regional, account: &Account, scratch: &Path) -> Result<()> {
    account.check()?;
    account.check_private(luft_policy::Policy::load().encryption.needs_recovery())?;
    let partition = system_partition()?;
    let state = state_partition(&partition)?;
    let top = Mounted::new(&partition, "subvolid=5", &scratch.join("top"))?;
    let marker = Marker::at(top.path());
    if marker.waiting_for()?.is_none() {
        return Ok(());
    }
    let mut system = Deployment::mount_running(top.path(), &scratch.join("system"))?;
    for user in people(&system.etc(""))? {
        system.remove_account(&user)?;
    }
    ensure!(
        uid_of(&account.name).is_none(),
        t!(
            L10N,
            "installer-user-name-taken",
            name = account.name.as_str()
        )
    );
    regional::apply(regional, &system)?;
    system.create_private(top.path(), &state, account)?;
    if let Err(error) = networks::keep_for_everyone(&system) {
        eprintln!("The Wi-Fi networks joined during setup weren't kept: {error:#}");
    }
    handoff::first_boot(&system, &account.name)?;
    handoff::end_setup(&system)?;
    match std::fs::remove_file(system.var(HOST_SECRET)) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(error.into()),
        _ => {}
    }
    system.finish()?;
    Tool::new("sync")
        .arg("--file-system")
        .arg(top.path())
        .run()?;
    Ok(marker.remove()?)
}

fn forget_fingerprints() -> Result<()> {
    for person in people(Path::new("/etc"))? {
        if let Err(error) = Tool::new("fprintd-delete").arg(&person).run() {
            eprintln!("{person}'s fingerprints stay on the reader: {error:#}");
        }
    }
    Ok(())
}

/// Has the next start erase this computer and leave it waiting for its next owner.
pub fn erase() -> Result<()> {
    Tool::new("trustctl")
        .args(["system-disk", "erase"])
        .run()
        .with_context(|| t!(L10N, "installer-erase-failed"))?;
    forget_fingerprints()
}

pub fn restart() {
    if let Err(error) = Tool::new("systemctl").args(["reboot", "--no-block"]).run() {
        eprintln!("The computer didn't restart: {error:#}");
    }
}
