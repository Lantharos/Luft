pub mod erase;
mod identity;
mod unfinished;

use std::path::Path;

use anyhow::{Result, ensure};
use luft_i18n::t;
use luft_installer_contract::Regional;

use crate::L10N;
use crate::install::Account;
use crate::install::configure::deployment::Deployment;
use crate::install::configure::{handoff, networks, regional, setup_account};
use crate::phase;
use crate::system::accounts::uid_of;
use crate::system::command::Tool;
use crate::system::files::write;
use crate::system::greetd;

/// Ends the installer's part: the next start is the owner's, on a computer
/// that hasn't been anyone's yet.
pub fn leave_to_owner(state_dir: &Path, scratch: &Path) -> Result<()> {
    identity::forget(scratch)?;
    write(
        &phase::unclaimed_marker(state_dir),
        &format!("{}\n", phase::WAITING_FOR_OWNER),
    )
}

/// Gets the computer ready for `account`: undoes what a claim that didn't
/// finish left, so it can be claimed again under any name.
pub fn prepare(state_dir: &Path, account: &Account) -> Result<()> {
    account.check()?;
    unfinished::undo(state_dir)?;
    ensure!(
        uid_of(&account.name).is_none(),
        t!(
            L10N,
            "installer-user-name-taken",
            name = account.name.as_str()
        )
    );
    Ok(())
}

pub fn claim(state_dir: &Path, regional: &Regional, account: &Account) -> Result<()> {
    let system = Deployment::running();
    regional::apply(regional, &system)?;
    Tool::new("hostnamectl")
        .args(["hostname", &regional.hostname])
        .run()?;
    phase::note_claim(state_dir, &account.name)?;
    account.create(&system)?;
    if let Err(error) = networks::keep_for_everyone(&system)
        .and_then(|()| Tool::new("nmcli").args(["connection", "reload"]).run())
    {
        eprintln!("The Wi-Fi networks joined during setup stay the setup account's: {error:#}");
    }
    handoff::first_boot(&system, &account.name)?;
    std::fs::remove_file(phase::unclaimed_marker(state_dir))?;
    handoff::sign_in(&system, &account.name)
}

pub fn start_owner_session() {
    if let Err(error) = greetd::start_again().and_then(|()| setup_account::remove()) {
        eprintln!("The owner's session didn't start: {error:#}");
    }
}
