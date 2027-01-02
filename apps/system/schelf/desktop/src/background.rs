mod luft;

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use luft_app::block_on;
use luft_software::apps::appimage::{self, Placement};
use luft_software::apps::flatpak::{self, Installation};
use luft_software::apps::{startup, updates};
use luft_software::task::{Cancel, Task};

use luft_policy::{Confined, Policy, Shown};
use schelf_core::operations::Job;
use schelf_core::store;
use schelf_core::store::install::download::SHIPPED;
use schelf_core::store::updates::Unchecked;
use schelf_core::updates::installed;
use schelf_core::{disk, host};

const SEEDS: &str = "/usr/share/luft/preinstall";

pub fn dispatch() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    if let Some(code) = arguments.first().and_then(|command| run(command)) {
        std::process::exit(code);
    }
}

fn run(command: &str) -> Option<i32> {
    let result = match command {
        "--sign-in" => sign_in(),
        "--update-apps" => update_apps(false),
        "--update-apps-with-luft" => update_apps(true),
        "--check-revocations" => store::check_revocations(),
        _ => return None,
    };
    Some(match result {
        Ok(()) => 0,
        Err(error) => {
            eprintln!("{error}");
            1
        }
    })
}

/// What a sign-in may need, one step after the other: the apps that became a part of Luft and
/// the ones it gets from the store, the launchers of installed apps, the graphics driver for
/// apps, and the updates that go with a new Luft.
fn sign_in() -> Result<(), String> {
    let mut failures = leave_to_luft();
    failures.extend(preinstall().err());
    integrate_apps();
    failures.extend(update_drivers().err());
    failures.extend(update_apps(true).err());
    finish(failures)
}

fn unwatched<T>(work: impl FnOnce(Task) -> Result<T, String>) -> Result<T, String> {
    work(Task {
        report: &|_| {},
        cancel: &Cancel::default(),
    })
}

fn quietly<T>(work: impl FnOnce(Task) -> Result<T, String>) -> Result<T, String> {
    unwatched(|task| {
        let _exclusive = task.exclusive()?;
        work(task)
    })
}

fn record() -> PathBuf {
    dirs::state_dir()
        .unwrap_or_default()
        .join("luft/preinstalled")
}

fn is_store_listing(path: &Path) -> bool {
    path.extension()
        .is_some_and(|extension| extension == "json")
}

fn files(folder: &str, wanted: fn(&Path) -> bool) -> Vec<PathBuf> {
    fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| wanted(path))
        .collect()
}

fn seeds() -> Vec<PathBuf> {
    let mut seeds = files(SEEDS, appimage::is_appimage);
    seeds.extend(files(SHIPPED, is_store_listing));
    seeds.sort();
    seeds
}

/// Whether the policy lets this account have `app`: any app, unless it confines the account to
/// a kiosk or a few apps.
fn allowed(policy: &Policy, account: &str, app: &str) -> bool {
    match policy.confines(account) {
        None => true,
        Some(Confined::Kiosk(shown)) => shown == Shown::App(app),
        Some(Confined::OneApp(one_app)) => one_app.apps.iter().any(|allowed| allowed == app),
    }
}

/// Removes the store's copies of apps that come with Luft now, whose launchers would hide the
/// system's. What the apps kept stays, and so do the files you chose to open with them.
fn leave_to_luft() -> Vec<String> {
    let copies: Vec<_> = store::record::all()
        .into_iter()
        .filter(|(id, _)| host::ships(id))
        .collect();
    if copies.is_empty() {
        return Vec::new();
    }
    let chosen = dirs::config_dir()
        .and_then(|config| fs::canonicalize(config.join("mimeapps.list")).ok())
        .and_then(|path| Some((fs::read(&path).ok()?, path)));
    let mut failures: Vec<String> = copies
        .into_iter()
        .filter_map(|(id, installed)| {
            let error = quietly(|_| store::install::remove(&id)).err()?;
            Some(format!("{}: {error}", installed.name))
        })
        .collect();
    failures.extend(
        chosen.and_then(|(choices, path)| Some(disk::replace(&path, &choices).err()?.to_string())),
    );
    failures
}

fn preinstall() -> Result<(), String> {
    let policy = Policy::load();
    if !policy.apps.downloaded {
        return Ok(());
    }
    let account = std::env::var("USER").unwrap_or_default();
    let mut failures = Vec::new();
    if policy.confines(&account).is_none() {
        install_seeds(&mut failures)?;
    }
    for (app, job) in organization_apps(&policy, &account) {
        if let Err(error) = job.and_then(|job| unwatched(|task| job.run(task))) {
            failures.push(format!("{app}: {error}"));
        }
    }
    finish(failures)
}

fn install_seeds(failures: &mut Vec<String>) -> Result<(), String> {
    let record = record();
    let mut done: BTreeSet<String> = fs::read_to_string(&record)
        .unwrap_or_default()
        .lines()
        .map(str::to_owned)
        .collect();
    for seed in seeds() {
        let Some(name) = seed
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
        else {
            continue;
        };
        if done.contains(&name) {
            continue;
        }
        if let Err(error) = install_seed(&seed) {
            failures.push(format!("{name}: {error}"));
            continue;
        }
        done.insert(name);
        fs::create_dir_all(record.parent().unwrap_or(Path::new("/")))
            .map_err(|error| error.to_string())?;
        let lines: Vec<&str> = done.iter().map(String::as_str).collect();
        fs::write(&record, lines.join("\n") + "\n").map_err(|error| error.to_string())?;
    }
    Ok(())
}

/// The apps the policy gives every account that this one doesn't have yet, which come back
/// when someone removed them.
fn organization_apps(policy: &Policy, account: &str) -> Vec<(String, Result<Job, String>)> {
    let apps = &policy.apps;
    let flathub = apps
        .from_flathub()
        .filter(|id| allowed(policy, account, id))
        .filter(|id| !flatpak::is_installed(id))
        .map(|id| (id.to_owned(), Ok(Job::InstallFlathub { id: id.to_owned() })));
    let store = apps
        .from_store()
        .filter(|id| allowed(policy, account, id))
        .filter(|id| !host::ships(id) && store::record::get(id).is_none())
        .map(|id| {
            let job = store::install::offered(id).map(|consent| Job::InstallStore {
                id: id.to_owned(),
                consent,
            });
            (id.to_owned(), job)
        });
    flathub.chain(store).collect()
}

fn install_seed(seed: &Path) -> Result<(), String> {
    if is_store_listing(seed) {
        return quietly(|task| store::install::install_shipped(seed, task));
    }
    let bundle = appimage::inspect(seed)?;
    let Placement { id, path } = appimage::placement(seed, &bundle, None);
    if appimage::list()
        .iter()
        .any(|app| app.id == id || app.path == path)
    {
        return Ok(());
    }
    let installed = quietly(|task| appimage::install_link(seed, task))?;
    block_on(appimage::reset(
        &installed.app.id,
        installed.declaration.as_ref(),
        false,
    ))
}

fn unchecked(apps: Vec<Unchecked>, failures: &mut Vec<String>) {
    failures.extend(
        apps.into_iter()
            .map(|Unchecked { name, reason }| format!("{name}: {reason}")),
    );
}

/// Updates the store apps that have a release this Luft takes. Over a
/// metered connection only those whose file is on the computer already are.
fn update_store_apps(failures: &mut Vec<String>, metered: bool) {
    let checked = store::updates::check();
    unchecked(checked.unchecked, failures);
    for update in checked
        .updates
        .into_iter()
        .filter(|update| !update.widens && (update.at_hand || !metered))
    {
        let key = update.key();
        let job = Job::UpdateStore {
            id: update.id,
            consent: update.consent,
        };
        match unwatched(|task| job.run(task)) {
            Ok(()) => {
                installed(&[key]);
                match &update.replacement {
                    Some(replacement) => eprintln!("Replaced {} with {replacement}", update.name),
                    None => eprintln!("Updated {} to {}", update.name, update.to),
                }
            }
            Err(error) => failures.push(format!("{}: {error}", update.name)),
        }
    }
}

fn update_drivers() -> Result<(), String> {
    let changes = flatpak::drivers::changes();
    if changes.is_empty() {
        return Ok(());
    }
    if changes.downloads() {
        block_on(flatpak::drivers::online());
    }
    unwatched(|task| flatpak::drivers::apply(&changes, task))
}

/// Updates apps. When a version of Luft started or was staged since apps
/// were last updated for one, Luft's own apps also download the releases that
/// go with the staged version; `with_luft` does only that, and nothing when
/// apps are up to date with Luft already.
fn update_apps(with_luft: bool) -> Result<(), String> {
    let versions = luft::Versions::now();
    let luft_changed = versions != luft::Versions::last();
    if with_luft && !luft_changed {
        return Ok(());
    }
    if luft_changed {
        block_on(flatpak::drivers::online());
    }
    let metered = block_on(metered());
    if metered && !luft_changed {
        eprintln!("Not updating apps over a metered connection.");
        return Ok(());
    }
    let mut failures = Vec::new();
    update_store_apps(&mut failures, metered);
    if metered {
        eprintln!("Only installing what's downloaded already over a metered connection.");
        return finish(failures);
    }
    if luft_changed {
        luft::download_ahead(&mut failures);
        if failures.is_empty() {
            versions.settle();
            versions.save()?;
        }
    }
    update_flatpaks(&mut failures);
    let drivers = flatpak::drivers::changes();
    if let Err(error) = unwatched(|task| flatpak::drivers::apply(&drivers, task)) {
        failures.push(error);
    }
    update_appimages(&mut failures);
    finish(failures)
}

/// Updates the Flatpak apps installed for this account. Updating those
/// installed for everyone asks an administrator, so they wait for Schelf.
fn update_flatpaks(failures: &mut Vec<String>) {
    let updates = match flatpak::updates() {
        Ok(updates) => updates,
        Err(error) => return failures.push(error),
    };
    let references: Vec<String> = updates
        .into_iter()
        .filter(|update| update.installed.installation == Installation::User)
        .map(|update| update.installed.reference)
        .collect();
    if references.is_empty() {
        return;
    }
    let keys: Vec<String> = references
        .iter()
        .map(|reference| format!("flatpak/{reference}"))
        .collect();
    let job = Job::UpdateFlatpaks {
        installation: Installation::User,
        references,
    };
    match unwatched(|task| job.run(task)) {
        Ok(()) => {
            eprintln!("Updated {} Flatpak apps and runtimes", keys.len());
            installed(&keys);
        }
        Err(error) => failures.push(error),
    }
}

fn update_appimages(failures: &mut Vec<String>) {
    for (app, available) in updates::appimages(&store::record::locals()) {
        let key = format!("appimage/{}", app.id);
        let job = Job::UpdateAppImage { id: app.id };
        match unwatched(|task| job.run(task)) {
            Ok(()) => {
                installed(&[key]);
                eprintln!(
                    "Updated {} to {}",
                    app.name,
                    available.version.as_deref().unwrap_or("its newest version")
                );
            }
            Err(error) => failures.push(format!("{}: {error}", app.name)),
        }
    }
}

fn finish(failures: Vec<String>) -> Result<(), String> {
    if failures.is_empty() {
        Ok(())
    } else {
        Err(failures.join("\n"))
    }
}

async fn metered() -> bool {
    match luft_app::dbus::system().await {
        Ok(system) => luft_app::dbus::network::metered(system).await,
        Err(_) => false,
    }
}

pub fn integrate_apps() {
    appimage::repair();
    flatpak::integrate();
    if let Err(error) = startup::refresh_all() {
        eprintln!("Couldn't update the apps that start when you sign in: {error}");
    }
}
