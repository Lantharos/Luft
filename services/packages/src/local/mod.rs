//! What administrators add by hand in `/usr/local`, which is on the encrypted volume, and the
//! data of services that come with neither Luft nor a system package.

mod folders;
pub mod programs;
mod services;

use std::fs;
use std::process::Command;

use anyhow::Result;

use crate::state::manifest::Build;
use luft_command::{all, run};
pub use services::start;

const ACCOUNTS: &str = "/usr/local/lib/sysusers.d";

/// Makes the accounts and brings in the folders their services need, before any of them starts.
pub fn prepare(packages: Option<&Build>) -> Result<()> {
    let accounts = if fs::read_dir(ACCOUNTS).is_ok_and(|mut files| files.next().is_some()) {
        run(&mut Command::new("systemd-sysusers")).map(drop)
    } else {
        Ok(())
    };
    all([accounts, folders::keep(packages)])
}
