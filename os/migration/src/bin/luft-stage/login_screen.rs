use std::fs;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result, ensure};
use luft_identity::accounts::database;

const GREETER: &str = "luft-greeter";
pub(super) const VAR: &str = "state/os/default/var/lib";

fn run(command: &mut Command) -> Result<()> {
    ensure!(
        command.status()?.success(),
        "Could not copy the login screen's settings"
    );
    Ok(())
}

/// Brings along the login screen's settings and the watchdog's records, with the login screen's
/// group as the new system numbers it.
pub(super) fn carry(state: &Path, root: &Path) -> Result<()> {
    let target = root.join(VAR);
    for name in [GREETER, "luft-watchdog"] {
        let source = state.join(VAR).join(name);
        if source.is_dir() {
            run(Command::new("/usr/bin/cp")
                .arg("-aT")
                .arg(source)
                .arg(target.join(name)))?;
        }
    }
    if !target.join(GREETER).is_dir() {
        return Ok(());
    }
    let deployment = fs::read_dir(root.join("state/deploy"))?
        .next()
        .context("Missing deployment")??;
    let groups = database(&deployment.path().join("etc"), "group")?;
    let group = groups
        .lines()
        .find_map(|line| line.strip_prefix("greetd:")?.split(':').nth(1))
        .context("The new system has no greetd group")?;
    run(Command::new("/usr/bin/chown")
        .arg("-R")
        .arg(format!("0:{group}"))
        .arg(target.join(GREETER)))
}
