mod exports;
pub mod request;
mod selinux;
mod system;
mod units;

use std::process::Command;

use anyhow::{Context, Result, bail};

use crate::command::run;
use crate::state::footprint::Footprint;
use crate::state::manifest::{Build, Declared};
use crate::state::sources::Sources;
use crate::state::{self, deployment, folder, image, load};
use request::Request;
pub use system::linked;

const REBUILD_UNIT: &str = "luft-system-packages-rebuild.service";

fn booted() -> Result<String> {
    deployment::booted().context("System packages need a sealed Luft system.")
}

fn merged() -> Option<Build> {
    linked().and_then(|folder| load(&folder))
}

/// Answers the request of a build on the connection systemd hands over.
pub fn serve() -> Result<()> {
    request::answer(|request| match request {
        Request::BringIn => bring_in(&booted()?),
        Request::TakeAway => take_away(merged().as_ref()),
        Request::Service(unit) => match merged() {
            Some(build) if build.enabled.contains(&unit) => units::follow_choice(&unit),
            _ => bail!("{unit} isn't a service of a system package."),
        },
    })
}

/// Puts the build made for `digest` in place and makes the running system use it, or, when
/// that fails, the one it had before.
fn bring_in(digest: &str) -> Result<()> {
    let old = merged();
    let build =
        load(&folder(digest, ".new")).context("The new build of the system packages is missing")?;
    let mut footprint = state::footprint()?;
    let before = footprint.clone();
    footprint.note(&build.declared);
    state::save_footprint(&footprint)?;
    state::swap_in(digest)?;
    if let Err(error) = apply(digest, old.as_ref(), &build, &mut footprint) {
        if let Err(restoring) = restore(digest, old.as_ref(), &build, &mut footprint, &before) {
            eprintln!("Putting the system packages back: {restoring:#}");
        }
        return Err(error);
    }
    state::remove_folder(&folder(digest, ".old"))
}

/// Takes every system package away. Every step is tried, and what couldn't be taken away stays
/// noted, so removing them again finishes the job.
fn take_away(old: Option<&Build>) -> Result<()> {
    let stopped = units::stop_leaving(old, None);
    let unlinked = system::link(None)
        .and_then(|()| system::refresh())
        .and_then(|()| exports::export(old, None));
    let cleared = state::footprint().and_then(|mut footprint| {
        footprint.hand_over(&image::declared()?);
        let cleared = footprint.clear(&Declared::default());
        state::save_footprint(&footprint)?;
        cleared
    });
    let settled = system::after_removal(old, None);
    stopped.and(unlinked).and(cleared).and(settled)
}

/// Whether someone took a package off the list between two builds, and all that's still on it
/// and was in the old build is in the new one. Only then is what the packages made deleted: a
/// build that merely stops naming a folder, as when a dependency changes its name in an update
/// or a package has to be left out, leaves the data in it alone.
fn removes(old: &Build, build: &Build) -> bool {
    let missing =
        |name: &String| old.version_of(name).is_some() && build.version_of(name).is_none();
    !old.requested.is_subset(&build.requested) && !build.requested.iter().any(missing)
}

fn apply(
    digest: &str,
    old: Option<&Build>,
    build: &Build,
    footprint: &mut Footprint,
) -> Result<()> {
    units::stop_leaving(old, Some(build))?;
    system::link(Some(&folder(digest, "")))?;
    system::refresh()?;
    system::settle(build)?;
    exports::export(old, Some(build))?;
    system::create_tmpfiles(build)?;
    if let Some(old) = old.filter(|old| removes(old, build)) {
        footprint.hand_over(&image::declared()?);
        footprint.clear(&footprint.staying(&old.declared, &build.declared))?;
        state::save_footprint(footprint)?;
    }
    system::after_removal(old, Some(build))?;
    if let Err(error) = units::start_arriving(old, build) {
        eprintln!("Starting the packages' services: {error:#}");
    }
    Ok(())
}

/// Undoes a build that couldn't be brought in: back to the one before, or to none, deleting
/// only what this build made beyond what was noted `before` it. Every step is tried, so one
/// that fails doesn't leave the rest in place.
fn restore(
    digest: &str,
    old: Option<&Build>,
    build: &Build,
    footprint: &mut Footprint,
    before: &Footprint,
) -> Result<()> {
    let stopped = units::stop_leaving(Some(build), old);
    let relinked = relink(digest, old)
        .and_then(|()| system::refresh())
        .and_then(|()| exports::export(Some(build), old));
    let cleared = footprint
        .clear(&before.with(old.map(|old| &old.declared)))
        .and_then(|()| state::save_footprint(footprint));
    let settled = system::after_removal(Some(build), old);
    let started = old.map_or(Ok(()), |old| units::start_arriving(Some(build), old));
    stopped.and(relinked).and(cleared).and(settled).and(started)
}

fn relink(digest: &str, old: Option<&Build>) -> Result<()> {
    let (current, previous) = (folder(digest, ""), folder(digest, ".old"));
    state::remove_folder(&current)?;
    if old.is_none() {
        return system::link(None);
    }
    std::fs::rename(&previous, &current)?;
    system::link(Some(&current))
}

/// At startup, before systemd-sysext merges: offers the build made for this version, or queues
/// one to be made once the network is up.
pub fn link() -> Result<()> {
    let requested = state::requested()?;
    if requested.is_empty() {
        return Ok(());
    }
    match state::current_for(&booted()?, &requested, &Sources::current(None)) {
        Some(folder) => system::link(Some(&folder)),
        None => {
            run(Command::new("systemctl").args(["start", "--no-block", REBUILD_UNIT])).map(drop)
        }
    }
}

/// At startup, after systemd-sysext merged and before tmpfiles: brings in users, groups,
/// configuration and udev rules for what's merged.
pub fn settle() -> Result<()> {
    let Some(build) = merged() else {
        return Ok(());
    };
    settle_build(&build)?;
    units::queue_enabled(&build)
}

fn settle_build(build: &Build) -> Result<()> {
    let mut footprint = state::footprint()?;
    footprint.note(&build.declared);
    state::save_footprint(&footprint)?;
    system::settle(build)?;
    exports::export(None, Some(build))
}

pub fn unlock() -> Result<()> {
    let _lock = state::Lock::take()?;
    link()?;
    let Some(build) = merged() else {
        return Ok(());
    };
    system::refresh()?;
    settle_build(&build)?;
    system::create_tmpfiles(&build)?;
    units::queue_enabled(&build)
}
