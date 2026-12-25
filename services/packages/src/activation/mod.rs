mod defaults;
mod exports;
mod folders;
mod libraries;
mod mounts;
pub mod request;
mod selinux;
mod system;
mod units;

use std::fs;
use std::process::Command;

use anyhow::{Context, Result, bail};

use crate::state::footprint::Footprint;
use crate::state::manifest::{Build, Declared};
use crate::state::sources::Sources;
use crate::state::{self, deployment, folder, image, load};
pub use defaults::withdraw;
use luft_command::{all, run};
use request::Request;
pub use system::linked;

const REBUILD_UNIT: &str = "luft-system-packages-rebuild.service";
const UNLOCK_UNIT: &str = "luft-system-packages-unlock.service";
const RUNTIME: &str = "/run/luft/system-packages";
const PROBLEM: &str = "/run/luft/system-packages/problem";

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
    let withdrawn = defaults::withdraw();
    let cleared = state::footprint().and_then(|mut footprint| {
        footprint.hand_over(&image::declared()?);
        let cleared = footprint.clear(&Declared::default(), folders::forget);
        state::save_footprint(&footprint)?;
        cleared
    });
    let settled = system::after_removal(old, None);
    all([stopped, unlinked, withdrawn, cleared, settled])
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
    system::settle(build, footprint)?;
    system::announce_devices(build)?;
    exports::export(old, Some(build))?;
    system::create_tmpfiles(build)?;
    if let Some(old) = old.filter(|old| removes(old, build)) {
        footprint.hand_over(&image::declared()?);
        let staying = footprint.staying(&old.declared, &build.declared);
        footprint.clear(&staying, folders::forget)?;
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
    let placed = old.map_or_else(defaults::withdraw, defaults::place);
    let cleared = footprint
        .clear(&before.with(old.map(|old| &old.declared)), folders::forget)
        .and_then(|()| state::save_footprint(footprint));
    let settled = system::after_removal(Some(build), old);
    let started = old.map_or(Ok(()), |old| units::start_arriving(Some(build), old));
    all([stopped, relinked, placed, cleared, settled, started])
}

fn relink(digest: &str, old: Option<&Build>) -> Result<()> {
    let (current, previous) = (folder(digest, ""), folder(digest, ".old"));
    state::remove_folder(&current)?;
    if old.is_none() {
        return system::link(None);
    }
    fs::rename(&previous, &current)?;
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
    all([
        settle_build(&build),
        system::announce_devices(&build),
        units::queue_enabled(&build),
    ])
}

fn settle_build(build: &Build) -> Result<()> {
    let mut footprint = state::footprint()?;
    footprint.note(&build.declared);
    state::save_footprint(&footprint)?;
    all([
        system::settle(build, &footprint),
        exports::export(None, Some(build)),
    ])
}

/// At the first sign-in, when homes are encrypted on their own: merges the packages and every
/// other system extension, and brings in what a session needs of the packages before it starts.
pub fn unlock() -> Result<()> {
    let _lock = state::Lock::take()?;
    prepare_session()
}

fn prepare_session() -> Result<()> {
    let linked = link();
    let build = merged();
    if let Err(error) = system::merge() {
        if build.is_none() {
            return Err(error);
        }
        system::link(None)?;
        fs::create_dir_all(RUNTIME)?;
        fs::write(PROBLEM, error.to_string())?;
        system::merge()?;
        return Err(error);
    }
    if let Some(build) = build
        && let Err(error) = settle_build(&build)
    {
        eprintln!("Setting up the system packages: {error:#}");
    }
    linked
}

/// Why the packages couldn't be merged at sign-in, unless they were since.
pub fn problem() -> Option<String> {
    fs::read_to_string(PROBLEM).ok()
}

fn unlocked() -> Result<bool> {
    Ok(Command::new("systemctl")
        .args(["is-active", "--quiet", UNLOCK_UNIT])
        .status()?
        .success())
}

/// After [`unlock`], while the session starts: brings in what packages and extensions need to
/// run in the background, and first what didn't make it in the time signing in waits.
pub fn start() -> Result<()> {
    let _lock = state::Lock::take()?;
    if !unlocked()? {
        prepare_session()?;
    }
    let reloaded = system::reload_units();
    let Some(build) = merged() else {
        return reloaded;
    };
    all([
        reloaded,
        system::announce_devices(&build),
        system::create_tmpfiles(&build),
        units::queue_enabled(&build),
    ])
}
