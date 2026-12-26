use std::collections::BTreeSet;
use std::process::Command;

use anyhow::Result;

use crate::state::{self, manifest::Build};
use luft_command::{run, text};

const UNSTARTABLE: [&str; 3] = [
    "RefuseManualStart=yes",
    "LoadState=masked",
    "LoadState=not-found",
];
const UNSTOPPABLE: [&str; 1] = ["RefuseManualStop=yes"];

/// Leaves out the units `systemctl show` says one of `refusing` about, such as those someone
/// masked, and those that only ever run as something else's dependency, like iSCSI's start-up
/// unit.
fn willing(shown: &str, refusing: &[&str], units: Vec<String>) -> Vec<String> {
    shown
        .split("\n\n")
        .zip(units)
        .filter(|(block, _)| !block.lines().any(|line| refusing.contains(&line)))
        .map(|(_, unit)| unit)
        .collect()
}

/// The units of `units` that can be started or stopped by hand, without templates, which only
/// run as instances.
fn by_hand(units: impl IntoIterator<Item = String>, refusing: &[&str]) -> Result<Vec<String>> {
    let units: Vec<String> = units
        .into_iter()
        .filter(|unit| !unit.contains("@."))
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    if units.is_empty() {
        return Ok(units);
    }
    let shown = text(
        Command::new("systemctl")
            .arg("show")
            .arg("--property=LoadState,RefuseManualStart,RefuseManualStop")
            .args(&units),
    )?;
    Ok(willing(&shown, refusing, units))
}

/// Starts or restarts each unit with a systemctl of its own, since one that can't be started
/// keeps all others named with it from starting. Sockets go first: one whose service already
/// runs can't start any more.
pub fn start(verb: &[&str], units: impl IntoIterator<Item = String>) -> Result<()> {
    let (sockets, others): (Vec<_>, Vec<_>) = by_hand(units, &UNSTARTABLE)?
        .into_iter()
        .partition(|unit| unit.ends_with(".socket"));
    each(verb, &sockets);
    each(verb, &others);
    Ok(())
}

fn each(verb: &[&str], units: &[String]) {
    std::thread::scope(|scope| {
        for unit in units {
            scope.spawn(move || {
                if let Err(error) = run(Command::new("systemctl").args(verb).arg(unit)) {
                    eprintln!("Starting {unit}: {error:#}");
                }
            });
        }
    });
}

/// At startup the units are only merged once the boot's targets are queued, so their links
/// don't pull them in by themselves.
pub fn queue_enabled(build: &Build) -> Result<()> {
    start(&["start", "--no-block"], wanted(build)?)
}

/// The services that start by themselves, without those someone turned off.
fn wanted(build: &Build) -> Result<BTreeSet<String>> {
    Ok(&enabled(Some(build)) - &state::services_off()?)
}

pub fn follow_choice(unit: &str) -> Result<()> {
    let verb = if state::services_off()?.contains(unit) {
        "stop"
    } else {
        "start"
    };
    run(Command::new("systemctl").args([verb, unit])).map(drop)
}

fn enabled(build: Option<&Build>) -> BTreeSet<String> {
    build
        .map(|build| build.enabled.iter().cloned().collect())
        .unwrap_or_default()
}

pub fn stop_leaving(old: Option<&Build>, new: Option<&Build>) -> Result<()> {
    let leaving = &enabled(old) - &enabled(new);
    let gone_units = old.into_iter().flat_map(|old| {
        old.packages
            .iter()
            .filter(|package| new.is_none_or(|new| new.version_of(&package.name).is_none()))
            .flat_map(|package| package.units.iter().cloned())
            .collect::<Vec<_>>()
    });
    let units = by_hand(leaving.into_iter().chain(gone_units), &UNSTOPPABLE)?;
    if units.is_empty() {
        return Ok(());
    }
    run(Command::new("systemctl").arg("stop").args(&units)).map(drop)
}

pub fn start_arriving(old: Option<&Build>, new: &Build) -> Result<()> {
    let changed = new.packages.iter().filter(|package| {
        old.and_then(|old| old.version_of(&package.name))
            .is_some_and(|version| version != package.version)
    });
    start(
        &["try-restart"],
        changed.flat_map(|package| package.units.iter().cloned()),
    )?;
    start(&["start"], &wanted(new)? - &enabled(old))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn starts_what_neither_a_mask_nor_the_unit_itself_forbids() {
        let shown = "RefuseManualStart=no\nLoadState=loaded\n\nRefuseManualStart=yes\nLoadState=loaded\n\nRefuseManualStart=no\nLoadState=masked\n";
        let units = ["virtqemud.socket", "iscsi-onboot.service", "docker.service"]
            .map(str::to_owned)
            .to_vec();
        assert_eq!(willing(shown, &UNSTARTABLE, units), ["virtqemud.socket"]);
    }
}
