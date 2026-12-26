mod defaults;
mod exports;
pub mod folders;
mod libraries;
pub mod mounts;
pub mod request;
mod selinux;
mod system;
pub mod units;

use std::fs;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result, bail};

use crate::local;
use crate::state::builds::{self, READY, folder, load, matching};
use crate::state::footprint::Footprint;
use crate::state::manifest::{Build, Declared};
use crate::state::sources::Sources;
use crate::state::{self, deployment, image};
pub use defaults::withdraw;
use luft_command::{all, run};
use request::Request;
pub use system::merged;

const REBUILD_UNIT: &str = "luft-system-packages-rebuild.service";
const UNLOCK_UNIT: &str = "luft-system-packages-unlock.service";
pub const RUNTIME: &str = "/run/luft/system-packages";

/// Where builds are mounted, each in a folder named by its number. The folder stays until the
/// restart, since programs may use a build long after it was replaced.
pub const MOUNTS: &str = "/run/luft/system-packages/mounts";
const PROBLEM: &str = "/run/luft/system-packages/problem";
const DAMAGED: &str =
    "The system packages are damaged. They're built again once the computer is online.";

/// Answers the request of a build on the connection systemd hands over.
pub fn serve() -> Result<()> {
    request::answer(|request| match request {
        Request::BringIn => bring_in(&deployment::running()?),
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
    let (old, mount) = (merged(), system::mounted());
    let build =
        load(&folder(digest, READY)).context("The new build of the system packages is missing")?;
    let mut footprint = state::footprint()?;
    let before = footprint.clone();
    footprint.note(&build.declared);
    state::save_footprint(&footprint)?;
    builds::exchange(digest)?;
    if let Err(error) = apply(digest, old.as_ref(), &build, &mut footprint) {
        let previous = Previous {
            build: old.as_ref(),
            mount: mount.as_deref(),
            footprint: &before,
        };
        if let Err(restoring) = restore(digest, &previous, &build, &mut footprint) {
            eprintln!("Putting the system packages back: {restoring:#}");
        }
        return Err(error);
    }
    if let Err(error) = system::detach_others(system::mounted().as_deref()) {
        eprintln!("Unmounting the system packages from before: {error:#}");
    }
    Ok(())
}

/// Takes every system package away. Every step is tried, and what couldn't be taken away stays
/// noted, so removing them again finishes the job.
fn take_away(old: Option<&Build>) -> Result<()> {
    let stopped = units::stop_leaving(old, None);
    let unlinked = system::link(None)
        .and_then(|()| system::refresh())
        .and_then(|()| exports::export(old, None))
        .and_then(|()| system::detach_others(None));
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
    system::attach(&folder(digest, ""))?;
    system::refresh()?;
    system::settle(build, footprint, false)?;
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

/// What the running system had before a build was put in place.
struct Previous<'a> {
    build: Option<&'a Build>,
    mount: Option<&'a Path>,
    footprint: &'a Footprint,
}

/// Undoes a build that couldn't be brought in: back to the one before, or to none, deleting
/// only what this build made beyond what was noted before it. Every step is tried, so one
/// that fails doesn't leave the rest in place.
fn restore(
    digest: &str,
    previous: &Previous,
    build: &Build,
    footprint: &mut Footprint,
) -> Result<()> {
    let old = previous.build;
    let stopped = units::stop_leaving(Some(build), old);
    let relinked = system::link(previous.mount)
        .and_then(|()| system::refresh())
        .and_then(|()| exports::export(Some(build), old))
        .and_then(|()| system::detach_others(previous.mount));
    let swapped = put_back(digest);
    let placed = old.map_or_else(defaults::withdraw, defaults::place);
    let declared = previous.footprint.with(old.map(|old| &old.declared));
    let cleared = footprint
        .clear(&declared, folders::forget)
        .and_then(|()| state::save_footprint(footprint));
    let settled = system::after_removal(Some(build), old);
    let started = old.map_or(Ok(()), |old| units::start_arriving(Some(build), old));
    all([
        stopped, relinked, swapped, placed, cleared, settled, started,
    ])
}

/// Puts the build that was in place before the last exchange back, if there was one, and
/// retires the one that failed.
fn put_back(digest: &str) -> Result<()> {
    let mut failed = folder(digest, "");
    if folder(digest, READY).exists() {
        builds::exchange(digest)?;
        failed = folder(digest, READY);
    }
    builds::retire(&failed)
}

fn queue_rebuild() -> Result<()> {
    run(Command::new("systemctl").args(["start", "--no-block", REBUILD_UNIT])).map(drop)
}

/// Mounts and links the build made for this version and the packages on the list, or queues
/// one to be made once the network is up. A build that can't be mounted is made anew.
fn offer() -> Result<()> {
    let requested = state::requested()?;
    if requested.is_empty() {
        return Ok(());
    }
    match matching(&deployment::running()?, &requested, &Sources::current(None))? {
        Some(folder) => system::attach(&folder)
            .context(DAMAGED)
            .or_else(|error| all([Err(error), builds::retire(&folder), queue_rebuild()])),
        None => queue_rebuild(),
    }
}

fn settle_build(build: &Build) -> Result<()> {
    let noted = match state::footprint() {
        Ok(noted) => noted,
        Err(error) => return all([Err(error), folders::hold_back_all(build)]),
    };
    let mut footprint = noted.clone();
    footprint.note(&build.declared);
    let saved = if footprint == noted {
        Ok(())
    } else {
        state::save_footprint(&footprint)
    };
    all([
        saved,
        system::settle(build, &footprint, true),
        exports::export(None, Some(build)),
    ])
}

/// At the first sign-in, when the encrypted volume opens: merges the packages and every other
/// system extension, and brings in what a session needs of the packages before it starts.
pub fn unlock() -> Result<()> {
    let _lock = state::Lock::take()?;
    prepare_session()
}

fn note_problem(error: &anyhow::Error) -> Result<()> {
    fs::create_dir_all(RUNTIME)?;
    fs::write(PROBLEM, error.to_string()).context("Noting what's wrong with the system packages")
}

/// Packages that can't be used never keep the other extensions from being merged.
fn prepare_session() -> Result<()> {
    let offered = offer();
    if let Err(error) = &offered {
        note_problem(error)?;
    }
    let build = merged();
    if let Err(error) = system::merge() {
        if system::mounted().is_none() {
            return Err(error);
        }
        note_problem(&error)?;
        system::link(None)?;
        system::detach_others(None)?;
        system::merge()?;
        return Err(error);
    }
    if let Some(build) = build
        && let Err(error) = settle_build(&build)
    {
        eprintln!("Setting up the system packages: {error:#}");
    }
    offered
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

/// After [`unlock`], while the session starts: brings in what packages, extensions and services
/// installed by hand need to run in the background, and first what didn't make it in the time
/// signing in waits.
pub fn start() -> Result<()> {
    let _lock = state::Lock::take()?;
    let prepared = if unlocked()? {
        Ok(())
    } else {
        prepare_session()
    };
    let build = merged();
    let mut results = vec![
        prepared,
        local::prepare(build.as_ref()),
        system::reload_units(),
    ];
    if let Some(build) = &build {
        results.extend([
            system::announce_devices(build),
            system::create_tmpfiles(build),
            units::queue_enabled(build),
        ]);
    }
    results.push(local::start());
    all(results)
}
