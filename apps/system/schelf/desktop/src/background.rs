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
use schelf_core::store::install::Reason;
use schelf_core::updates::installed;

const SEEDS: &str = "/usr/share/luft/preinstall";

pub fn run(command: &str) -> Option<i32> {
    let result = match command {
        "--preinstall" => preinstall(),
        "--update-apps" => update_apps(false),
        "--update-apps-with-luft" => update_apps(true),
        "--update-drivers" => update_drivers(),
        "--check-revocations" => store::check_revocations(),
        "--integrate-apps" => {
            integrate_apps();
            Ok(())
        }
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

fn quietly<T>(work: impl FnOnce(Task) -> Result<T, String>) -> Result<T, String> {
    let cancel = Cancel::default();
    let task = Task {
        report: &|_| {},
        cancel: &cancel,
    };
    let _exclusive = task.exclusive()?;
    work(task)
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

fn seeds() -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(SEEDS) else {
        return Vec::new();
    };
    let mut seeds: Vec<PathBuf> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| appimage::is_appimage(path) || is_store_listing(path))
        .collect();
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
        if let Err(error) = job.and_then(|job| quietly(|task| job.run(task))) {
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
        .filter(|id| store::record::get(id).is_none())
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
    let Placement { id, path } = appimage::placement(seed, &bundle);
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

/// Updates the store apps that have a release this Luft takes. Over a
/// metered connection only those whose file is on the computer already are.
fn update_store_apps(failures: &mut Vec<String>, metered: bool) {
    let found = match store::updates::find() {
        Ok(found) => found,
        Err(error) => return failures.push(error),
    };
    for update in found
        .into_iter()
        .filter(|update| !update.widens && (update.at_hand || !metered))
    {
        match quietly(|task| {
            store::install::install(&update.id, &update.consent, Reason::Update, task)
        }) {
            Ok(()) => {
                installed(&[update.key()]);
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
    quietly(|task| flatpak::drivers::apply(&changes, task))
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
    }
    update_flatpaks(&mut failures);
    if let Err(error) = quietly(|task| flatpak::drivers::apply(&flatpak::drivers::changes(), task))
    {
        failures.push(error);
    }
    update_appimages(&mut failures);
    if luft_changed && failures.is_empty() {
        versions.settle();
        versions.save()?;
    }
    finish(failures)
}

/// Updates the Flatpak apps installed for this account. Updating those
/// installed for everyone asks an administrator, so they wait for Schelf.
fn update_flatpaks(failures: &mut Vec<String>) {
    let updates = match flatpak::updates() {
        Ok(updates) => updates,
        Err(error) => return failures.push(error),
    };
    let references: Vec<&str> = updates
        .iter()
        .filter(|update| update.installed.installation == Installation::User)
        .map(|update| update.installed.reference.as_str())
        .collect();
    if references.is_empty() {
        return;
    }
    match quietly(|task| flatpak::update(Installation::User, &references, None, task)) {
        Ok(()) => {
            eprintln!("Updated {} Flatpak apps and runtimes", references.len());
            flatpak::integrate();
            let keys: Vec<String> = references
                .iter()
                .map(|reference| format!("flatpak/{reference}"))
                .collect();
            installed(&keys);
        }
        Err(error) => failures.push(error),
    }
}

fn update_appimages(failures: &mut Vec<String>) {
    let managed: BTreeSet<String> = store::record::all()
        .into_values()
        .map(|installed| installed.local)
        .collect();
    for (app, _) in updates::appimages()
        .into_iter()
        .filter(|(app, _)| !managed.contains(&app.id))
    {
        match quietly(|task| appimage::update(&app, task)) {
            Ok(updated) => {
                installed(&[format!("appimage/{}", app.id)]);
                eprintln!(
                    "Updated {} to {}",
                    updated.name,
                    updated.version.as_deref().unwrap_or("its newest version")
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
