pub mod fingerprint;
pub mod window;

use std::path::Path;

use anyhow::Result;
use luft_disks::systems;

use crate::install::configure::deployment::Deployment;
use crate::install::configure::{account, handoff, keyring, setup_account};
use crate::phase::{self, Phase};
use crate::system::{greetd, wait};

pub fn finish(state_dir: &Path) -> Result<()> {
    if let Err(error) = wait(systems::remove_old_system_startups()) {
        eprintln!("The replaced system's start entries weren't removed: {error}");
    }
    greetd::stop_signing_in(&Path::new("/var").join(greetd::INITIAL_SESSION))?;
    keyring::forget_handoffs()?;
    window::forget(state_dir)?;
    std::fs::remove_file(phase::marker(state_dir))?;
    Ok(())
}

pub fn expire(state_dir: &Path) -> Result<()> {
    if phase::detect(state_dir) != Phase::FirstBoot {
        return Ok(());
    }
    let Some(user) = phase::pending_user(state_dir) else {
        return Ok(());
    };
    let system = Deployment::running();
    let initial_session = system.var(greetd::INITIAL_SESSION);
    if greetd::signs_in(&initial_session).as_deref() == Some(setup_account::NAME) {
        handoff::sign_in(&system, &user)?;
    }
    if account::ids(&system.etc(""), setup_account::NAME).is_ok()
        && let Err(error) = setup_account::remove()
    {
        eprintln!("The setup account wasn't removed: {error:#}");
    }
    window::count_boot(state_dir)?;
    if window::is_open(state_dir) {
        return Ok(());
    }
    eprintln!("Setup wasn't finished in time, so this computer asks for {user}'s password again");
    let state_dir = state_dir.to_owned();
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(async move { tokio::task::spawn_blocking(move || finish(&state_dir)).await })?
}
