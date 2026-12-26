mod third_party;

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use anyhow::{Context, Result, bail};
use luft_command::all;
use serde_json::json;

use crate::activation::request::{self, Request};
use crate::activation::{self, merged};
use crate::build::{self, Built, CACHE, Gate, Plan};
use crate::repositories;
use crate::state::builds::{self, IMAGE, READY, UNFINISHED, folder, load, matching};
use crate::state::deployment;
use crate::state::manifest::Build;
use crate::state::requested::{self, Requested};
use crate::state::sources::{self, Sources};
use crate::state::{self, Lock, STATE, remove_folder};
use crate::store::objects::{self, Copy};
use crate::store::{self, cleanup, damage};

pub use third_party::{add_repository, describe_repository, install_file, remove_repository};

#[derive(Clone, Copy, Debug)]
pub enum Step {
    Downloading,
    Building,
    Starting,
}

impl Step {
    pub fn name(self) -> &'static str {
        match self {
            Self::Downloading => "downloading",
            Self::Building => "building",
            Self::Starting => "starting",
        }
    }
}

pub type Report = Arc<dyn Fn(Step) + Send + Sync>;

/// Asks for an administrator's approval of a change that isn't plain, failing when it's
/// refused.
pub type Escalate = Arc<dyn Fn() -> Result<()> + Send + Sync>;

/// Refused because the change needed an administrator, who didn't approve it.
#[derive(Debug)]
pub struct NotApproved;

impl std::fmt::Display for NotApproved {
    fn fmt(&self, formatter: &mut std::fmt::Formatter) -> std::fmt::Result {
        formatter.write_str("An administrator has to approve this change.")
    }
}

impl std::error::Error for NotApproved {}

fn quiet() -> Report {
    Arc::new(|_| {})
}

/// How a build for the running version is held to the change someone asked for.
#[derive(Default)]
struct Asked {
    gate: Option<Gate>,
    needed: Vec<String>,
    makes_room: bool,
}

/// Frees what nothing uses any more, which is tried again later when it fails, as with an image
/// that can't be read, so it never holds back a change.
fn clean_up() {
    if let Err(error) = cleanup::run() {
        eprintln!("Freeing what system packages no longer need: {error:#}");
    }
}

/// Builds the packages for `digest` into its `.ready` folder and returns the files of the kept
/// root that are stored too, or nothing when the build would have the versions `newer_than` has.
fn build_into(
    digest: &str,
    requested: &Requested,
    sources: &Sources,
    newer_than: Option<Build>,
    asked: Asked,
    report: &Report,
) -> Result<Option<Vec<Copy>>> {
    builds::retire(&folder(digest, READY))?;
    clean_up();
    let check = damage::found()?;
    let keep = deployment::booted().as_deref() == Some(digest);
    let partial = folder(digest, UNFINISHED);
    builds::make_private(&partial)?;
    let (wanted, sources, report, image) = (
        requested.clone(),
        sources.clone(),
        report.clone(),
        partial.join(IMAGE),
    );
    let building = digest.to_owned();
    let built = build::isolated(move || {
        let plan = Plan {
            digest: &building,
            requested: &wanted,
            sources: &sources,
            image: &image,
            newer_than: newer_than.as_ref().filter(|_| !check),
            gate: asked.gate.as_ref(),
            needed: &asked.needed,
            keep,
            check,
            makes_room: asked.makes_room,
        };
        build::build(&plan, &*report)
    });
    let finished = built.and_then(|built| match built {
        Some(Built { build, copies }) => builds::finish(digest, &build).map(|()| Some(copies)),
        None => Ok(None),
    });
    remove_folder(&partial)?;
    if matches!(finished, Ok(Some(_))) {
        store::settled()?;
    }
    finished
}

/// Retires the builds of versions that can't start on the computer any more.
fn retire_gone() -> Result<()> {
    build::root::kept::prune(deployment::booted().as_deref())?;
    let versions = deployment::all()?;
    for build in builds::whole()? {
        let starts = build.file_name().is_some_and(|name| {
            let name = name.to_string_lossy();
            versions
                .iter()
                .any(|digest| name.strip_suffix(READY).unwrap_or(&name) == digest)
        });
        if !starts {
            builds::retire(&build)?;
        }
    }
    Ok(())
}

/// Frees what nothing uses any more.
fn prune() -> Result<()> {
    all([retire_gone(), cleanup::run()])
}

/// Leaves nothing of the system packages behind once there are none, but the software sources
/// that were added, and what may be in use until the restart.
fn forget() -> Result<()> {
    state::save_requested(&Requested::new())?;
    for build in builds::whole()? {
        builds::retire(&build)?;
    }
    let kept = [
        PathBuf::from(repositories::FOLDER),
        PathBuf::from(repositories::KEYS),
        state::lock(),
        builds::builds(),
        builds::retired(),
        store::objects(),
    ];
    for folder in [CACHE, STATE] {
        for path in builds::listed(Path::new(folder))? {
            if kept.contains(&path) {
                continue;
            }
            let removed = if path.symlink_metadata()?.is_dir() {
                fs::remove_dir_all(&path)
            } else {
                fs::remove_file(&path)
            };
            removed.with_context(|| format!("Removing {}", path.display()))?;
        }
    }
    clean_up();
    Ok(())
}

/// Builds the packages in `requested` for the running version and has the running system use
/// them, or takes them all away when there are none. Returns what [`build_into`] does.
fn activate(
    digest: &str,
    requested: &Requested,
    sources: &Sources,
    asked: Asked,
    report: &Report,
) -> Result<Vec<Copy>> {
    if requested.is_empty() {
        if let Some(gate) = &asked.gate
            && gate.current.as_ref().is_some_and(|build| {
                !build.privileges.is_empty() || !build.packages.iter().all(|package| package.plain)
            })
        {
            (gate.escalate)()?;
        }
        request::send(Request::TakeAway)?;
        return forget().map(|()| Vec::new());
    }
    let copies = build_into(digest, requested, sources, None, asked, report)?;
    report(Step::Starting);
    request::send(Request::BringIn)?;
    Ok(copies.unwrap_or_default())
}

/// Puts the build just made for a version that isn't running in place for its next start.
fn swap_in(digest: &str) -> Result<()> {
    builds::exchange(digest)?;
    builds::retire(&folder(digest, READY))
}

fn prepare_others(requested: &Requested, sources: &Sources, makes_room: bool) {
    let booted = deployment::booted();
    let others = deployment::all().unwrap_or_default();
    for other in others
        .iter()
        .filter(|other| Some(*other) != booted.as_ref())
    {
        if requested.is_empty() {
            continue;
        }
        let prepared = matching(other, requested, sources).and_then(|there| {
            if there.is_some() {
                return Ok(());
            }
            let asked = Asked {
                makes_room,
                ..Asked::default()
            };
            build_into(other, requested, sources, None, asked, &quiet())?;
            swap_in(other)
        });
        if let Err(error) = prepared {
            eprintln!("Preparing the system packages for {other}: {error:#}");
        }
    }
}

/// Has the kept root use the stored files' space, without which it only takes up more.
fn share(copies: &[Copy]) {
    if let Err(error) = objects::share(copies) {
        eprintln!("Sharing the build root's files: {error:#}");
    }
}

/// What's left of a change once the running system has it, done after the caller has its answer:
/// the builds for the other versions on the computer, and giving back space.
pub struct Afterwards {
    _lock: Lock,
    requested: Requested,
    sources: Sources,
    copies: Vec<Copy>,
    makes_room: bool,
}

impl Afterwards {
    pub fn finish(self) -> Result<()> {
        share(&self.copies);
        prepare_others(&self.requested, &self.sources, self.makes_room);
        prune()
    }
}

/// Forgets what was chosen for the services of packages that are gone, so they start again when
/// the packages come back.
fn forget_services(before: Option<Build>, removed: &[String]) -> Result<()> {
    let off = state::services_off()?;
    let gone: BTreeSet<String> = before
        .into_iter()
        .flat_map(|build| build.packages)
        .filter(|package| removed.contains(&package.name))
        .flat_map(|package| package.units)
        .collect();
    if off.is_disjoint(&gone) {
        return Ok(());
    }
    state::save_services_off(&(&off - &gone))
}

/// Has a service of the system packages start by itself, now and at every start, or never.
pub fn set_service(unit: &str, on: bool) -> Result<()> {
    let _lock = Lock::take()?;
    if !merged().is_some_and(|build| build.enabled.iter().any(|service| service == unit)) {
        bail!("{unit} isn't a service of a system package.");
    }
    let mut off = state::services_off()?;
    let changed = if on {
        off.remove(unit)
    } else {
        off.insert(unit.to_owned())
    };
    if changed {
        state::save_services_off(&off)?;
    }
    request::send(Request::Service(unit.to_owned()))
}

/// Adds and removes system packages with the sources in `sources`, and makes the running
/// system use the new set. With `escalate`, a change that isn't plain asks for an
/// administrator before anything is merged. The build before is only retired once the new list
/// is saved, so a sign-in after a power cut always finds the one that belongs to the list.
fn change_locked(
    current: &Requested,
    add: &[String],
    remove: &[String],
    sources: &Sources,
    escalate: Option<Escalate>,
    report: &Report,
) -> Result<(Requested, Vec<Copy>)> {
    let digest = deployment::running()?;
    matching(&digest, current, sources)?;
    let before = merged();
    let asked = Asked {
        gate: escalate.map(|escalate| Gate {
            current: before.clone(),
            escalate,
        }),
        needed: add.to_vec(),
        makes_room: add.is_empty(),
    };
    let changed = requested::changed(current, add, remove).and_then(|next| {
        let copies = activate(&digest, &next, sources, asked, report)?;
        state::save_requested(&next)?;
        Ok((next, copies))
    });
    match changed {
        Ok(changed) => {
            builds::retire(&folder(&digest, READY))?;
            sources::discard(remove)?;
            forget_services(before, remove)?;
            Ok(changed)
        }
        Err(error) => {
            if current.is_empty() {
                forget()?;
            }
            Err(error)
        }
    }
}

/// Adds and removes system packages, and makes the running system use the new set. The other
/// versions on the computer get it from what's left afterwards.
pub fn change(
    add: &[String],
    remove: &[String],
    escalate: Option<Escalate>,
    report: Report,
) -> Result<Afterwards> {
    let lock = Lock::take()?;
    let sources = Sources::current(None);
    let (requested, copies) = change_locked(
        &state::requested()?,
        add,
        remove,
        &sources,
        escalate,
        &report,
    )?;
    Ok(Afterwards {
        _lock: lock,
        requested,
        sources,
        copies,
        makes_room: add.is_empty(),
    })
}

/// Builds the system packages for this version when it started without them, and for the
/// other versions on the computer, such as an update that was just downloaded.
pub fn rebuild() -> Result<()> {
    if state::requested()?.is_empty() {
        return Ok(());
    }
    let lock = Lock::take()?;
    let requested = state::requested()?;
    let sources = Sources::current(None);
    let digest = deployment::running()?;
    let mut copies = Vec::new();
    if matching(&digest, &requested, &sources)?.is_none() {
        copies = activate(&digest, &requested, &sources, Asked::default(), &quiet())?;
        builds::retire(&folder(&digest, READY))?;
    }
    Afterwards {
        _lock: lock,
        requested,
        sources,
        copies,
        makes_room: false,
    }
    .finish()
}

/// Builds the packages for `digest` again when newer versions of them are out, or when the
/// drive damaged some of them, and puts the build in place: into the running system for the
/// running version, with the build before put back when that fails, and for its next start for
/// any other.
fn refresh(digest: &str, requested: &Requested, sources: &Sources, running: bool) -> Result<()> {
    let current = matching(digest, requested, sources)?.and_then(|folder| load(&folder));
    let Some(copies) = build_into(
        digest,
        requested,
        sources,
        current,
        Asked::default(),
        &quiet(),
    )?
    else {
        return Ok(());
    };
    if !running {
        return swap_in(digest);
    }
    request::send(Request::BringIn)?;
    builds::retire(&folder(digest, READY))?;
    share(&copies);
    Ok(())
}

/// Brings the system packages up to their newest versions for every version on the computer,
/// so fixes from Fedora and the software sources arrive without waiting for an update of Luft.
pub fn update() -> Result<()> {
    if state::requested()?.is_empty() {
        return Ok(());
    }
    let _lock = Lock::take()?;
    let requested = state::requested()?;
    let sources = Sources::current(None);
    let booted = deployment::running()?;
    let damaged = damage::found()?;
    let updated = refresh(&booted, &requested, &sources, true);
    let mut whole = updated.is_ok();
    for other in deployment::all()?.iter().filter(|other| **other != booted) {
        if let Err(error) = refresh(other, &requested, &sources, false) {
            eprintln!("Updating the system packages for {other}: {error:#}");
            whole = false;
        }
    }
    if damaged && whole {
        damage::note()?;
    }
    prune()?;
    updated
}

/// Downloads what installing `names` would, unless the packages are being changed, so the
/// install that follows finds everything in the cache.
pub fn prepare(names: &[String]) -> Result<()> {
    let Some(_lock) = Lock::try_take()? else {
        return Ok(());
    };
    let requested = requested::changed(&state::requested()?, names, &[])?;
    let (digest, sources) = (deployment::running()?, Sources::current(None));
    build::isolated(move || build::prepare(&digest, &requested, &sources))
}

/// Brings the repositories' metadata up to date while system packages are in use, unless
/// they're being changed, which does it anyway.
pub fn refresh_metadata() -> Result<()> {
    if state::requested()?.is_empty() {
        return Ok(());
    }
    match Lock::try_take()? {
        Some(_lock) => build::refresh_metadata(),
        None => Ok(()),
    }
}

/// Frees what no build needs any more, unless the packages are being changed, which does it
/// anyway.
pub fn clean() -> Result<()> {
    match Lock::try_take()? {
        Some(_lock) => cleanup::run(),
        None => Ok(()),
    }
}

/// Leaves dnf's cache only what the builds on the computer use, once nothing is being changed,
/// such as packages a prepared install that didn't happen downloaded.
pub fn tidy() -> Result<()> {
    match Lock::try_take()? {
        Some(_lock) => build::tidy(),
        None => Ok(()),
    }
}

/// The system packages, what the running system has merged and the repositories that were
/// added, as JSON.
pub fn list() -> Result<String> {
    let requested = state::requested()?;
    let merged = merged();
    let packages = merged
        .as_ref()
        .map(|build| &build.packages[..])
        .unwrap_or_default();
    let left_out = merged.as_ref().map_or_else(
        || {
            let problem = activation::problem();
            requested
                .iter()
                .filter_map(|name| Some((name.clone(), problem.clone()?)))
                .collect()
        },
        |build| build.left_out.clone(),
    );
    Ok(json!({
        "requested": requested,
        "packages": packages,
        "services": merged.as_ref().map(|build| &build.enabled[..]).unwrap_or_default(),
        "servicesOff": state::services_off()?,
        "leftOut": left_out,
        "size": merged.as_ref().map_or(0, |build| build.size),
        "pending": merged.map(|build| build.requested).unwrap_or_default() != requested,
        "repositories": repositories::list(),
    })
    .to_string())
}
