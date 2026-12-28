use std::collections::HashMap;
use std::sync::Mutex;
use std::thread::{self, JoinHandle};

use luft_dbus::runtime;
use luft_software::task::{Cancel, Task};
use schelf_core::library::{self, InstalledApp, Source};
use schelf_core::operations::Job;
use schelf_core::updates::{self, AppUpdate};
use serde_json::json;

use crate::Sender;

static ACTIVE: Mutex<Option<JoinHandle<()>>> = Mutex::new(None);

pub fn finish() {
    if let Some(handle) = ACTIVE.lock().unwrap().take() {
        let _ = handle.join();
    }
}

pub type Jobs = HashMap<String, Plan>;

pub fn inventory(out: &Sender, jobs: &mut Jobs) -> Vec<InstalledApp> {
    let apps = library::installed();
    jobs.retain(|key, _| !key.starts_with("remove/"));
    for app in &apps {
        if let Some(job) = remove(app) {
            jobs.insert(
                format!("remove/{}", app.key),
                Plan {
                    job,
                    key: Some(app.key.clone()),
                },
            );
        }
    }
    out.send("schelf.library", &apps);
    apps
}

pub fn check(out: &Sender, jobs: &mut Jobs) {
    let found = runtime::block_on(updates::find());
    jobs.retain(|key, _| !key.starts_with("update/"));
    for item in &found.apps {
        if let Some(job) = update(item) {
            jobs.insert(
                format!("update/{}", item.key),
                Plan {
                    job,
                    key: Some(item.key.clone()),
                },
            );
        }
    }
    out.send(
        "schelf.updates",
        &json!({"apps":found.apps,"failed": found.failed,"ahead":found.ahead}),
    );
}

fn remove(app: &InstalledApp) -> Option<Job> {
    if let Some(id) = app.listing.clone() {
        return Some(Job::RemoveStore { id });
    }
    let id = app.id.clone();
    Some(match app.source {
        Source::Flatpak => Job::RemoveFlatpak {
            installation: app.installation?,
            reference: app.reference.clone()?,
        },
        Source::AppImage => Job::RemoveAppImage { id },
        Source::Folder => Job::RemoveFolder { id },
        Source::StoreTool => Job::RemoveStoreTool { name: id },
        Source::Debian => Job::RemoveDeb {
            package: app.package.clone()?,
        },
        Source::System => Job::RemoveSystemPackages { packages: vec![id] },
        Source::Sabine | Source::Extension => return None,
    })
}

fn update(item: &AppUpdate) -> Option<Job> {
    if let Some(store) = &item.store {
        return Some(Job::UpdateStore {
            id: store.id.clone(),
            consent: store.consent.clone(),
        });
    }
    Some(match item.source {
        Source::Flatpak => Job::UpdateFlatpaks {
            installation: item.installation?,
            references: vec![item.reference.clone()?],
        },
        Source::AppImage => Job::UpdateAppImage {
            id: item.id.clone(),
        },
        Source::StoreTool => Job::UpdateStoreTool {
            name: item.id.clone(),
        },
        Source::System => Job::UpdateSystemPackages,
        Source::Debian => Job::UpdateDebs,
        _ => return None,
    })
}

#[derive(Clone)]
pub struct Plan {
    pub job: Job,
    pub key: Option<String>,
}

pub fn run(out: Sender, plan: Plan, cancel: Cancel) {
    let mut active = ACTIVE.lock().unwrap();
    if let Some(handle) = active.take() {
        let _ = handle.join();
    }
    *active = Some(thread::spawn(move || {
        let report = |progress| out.send("schelf.progress", &progress);
        let result = plan.job.run(Task {
            report: &report,
            cancel: &cancel,
        });
        if result.is_ok()
            && let Some(key) = plan.key
        {
            updates::installed(&[key]);
        }
        let error = result.err().filter(|_| !cancel.is_cancelled());
        out.send(
            "schelf.finished",
            &json!({"error":error,"cancelled":cancel.is_cancelled()}),
        );
    }));
}
