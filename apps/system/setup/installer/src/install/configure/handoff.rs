use std::path::{Path, PathBuf};

use anyhow::Result;
use luft_storage::unclaimed::{Marker, WaitingFor};

use super::deployment::Deployment;
use super::setup_account;
use crate::system::files::write;
use crate::system::greetd;

const MARKER: &str = "lib/installer/first-boot";

pub fn prepare(deployment: &Deployment, user: &str) -> Result<()> {
    sign_in(deployment, user)?;
    first_boot(deployment, user)
}

pub fn sign_in(deployment: &Deployment, user: &str) -> Result<()> {
    let initial_session = deployment.var(greetd::INITIAL_SESSION);
    greetd::sign_in_at_start(&initial_session, user)?;
    deployment.relabel(&[folder_of(initial_session)])
}

pub fn first_boot(deployment: &Deployment, user: &str) -> Result<()> {
    let marker = deployment.var(MARKER);
    write(&marker, &format!("{user}\n"))?;
    deployment.relabel(&[folder_of(marker)])
}

/// Starts setup at this start, run by an account that exists only while nobody owns the computer.
pub fn start_setup(system: &Deployment) -> Result<()> {
    setup_account::create(&system.root)?;
    let home = setup_account::make_home(&system.root, &system.var(""))?;
    let initial_session = system.var(greetd::INITIAL_SESSION);
    greetd::start_setup_at_start(&initial_session, setup_account::NAME)?;
    system.relabel(&setup_account::FILES.map(|name| system.etc(name)))?;
    system.relabel(&[home, folder_of(initial_session)])
}

/// Removes the account that ran setup, once there's one for the owner.
pub fn end_setup(system: &Deployment) -> Result<()> {
    greetd::stop_signing_in(&system.var(greetd::INITIAL_SESSION))?;
    system.remove_account(setup_account::NAME)
}

/// Leaves the new system without anyone's account, for whoever installed it to finish.
pub fn wait_for_owner(deployment: &Deployment, top: &Path) -> Result<()> {
    let marker = Marker::at(top);
    marker.keep_chosen(&deployment.root)?;
    Ok(marker.wait_for(WaitingFor::Installer)?)
}

fn folder_of(path: PathBuf) -> PathBuf {
    path.parent().map(ToOwned::to_owned).unwrap_or(path)
}
