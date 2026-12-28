use std::collections::HashMap;
use std::sync::{
    OnceLock,
    atomic::{AtomicU64, Ordering},
};

use luft_dbus::runtime;
use luft_software::task::Cancel;
use schelf_core::library::{InstalledApp, Source};
use schelf_core::operations::{Job, Outcome, Request};
use schelf_core::store::revocations::{self, Block};
use schelf_core::updates::{self, AppUpdate};
use schelf_lib::native::{self, Activity, Notice, Queue};
use serde_json::json;

use crate::Sender;

static QUEUE: OnceLock<Queue> = OnceLock::new();
static ACTIVE: AtomicU64 = AtomicU64::new(0);

fn report(out: &Sender, event: Activity<'_>) {
    match event {
        Activity::List(list) => out.send("schelf.activity", &list),
        Activity::Notice(Notice::Changed {
            id,
            progress: Some(progress),
            ..
        }) if *id == ACTIVE.load(Ordering::Acquire) => out.send("schelf.progress", progress),
        Activity::Notice(Notice::Finished { id, outcome, error }) => {
            if ACTIVE
                .compare_exchange(*id, 0, Ordering::AcqRel, Ordering::Acquire)
                .is_ok()
            {
                let error = if *outcome == Outcome::Failed {
                    error.as_deref()
                } else {
                    None
                };
                let cancelled = *outcome == Outcome::Cancelled;
                out.send(
                    "schelf.finished",
                    &json!({"cancelled":cancelled,"error":error}),
                );
            } else if *outcome == Outcome::Done {
                out.send("schelf.external", id);
            }
        }
        _ => (),
    }
}

pub fn start(out: Sender) {
    std::thread::spawn(native::integrate_apps);
    let queue = QUEUE.get_or_init(|| Queue::observe(move |event| report(&out, event)));
    runtime::spawn(async move {
        if let Err(error) = native::serve(queue.clone()).await {
            eprintln!("Schelf can't take operations from the command line: {error}");
        }
    });
}
pub fn finish() {
    if let Some(queue) = QUEUE.get() {
        queue.wait_until_settled();
    }
}
pub fn stop(id: u64) {
    if id != 0
        && let Some(queue) = QUEUE.get()
    {
        queue.stop(id);
    }
}
pub fn cancel_active() {
    stop(ACTIVE.load(Ordering::Acquire));
}

pub type Jobs = HashMap<String, Plan>;

#[derive(serde::Serialize)]
struct Entry<'a> {
    #[serde(flatten)]
    app: &'a InstalledApp,
    removable: bool,
    block: Option<Block>,
}

pub fn inventory(out: &Sender, jobs: &mut Jobs) -> Vec<InstalledApp> {
    let apps = native::installed();
    jobs.retain(|key, _| !key.starts_with("remove/"));
    let list = revocations::current();
    let mut entries = Vec::with_capacity(apps.len());
    for app in &apps {
        let removal = remove(app);
        let block = app
            .listing
            .as_deref()
            .and_then(|id| list.as_ref()?.block(id, app.version.as_deref()));
        entries.push(Entry {
            app,
            removable: removal.is_some(),
            block,
        });
        if let Some(job) = removal {
            jobs.insert(
                format!("remove/{}", app.key),
                Plan {
                    job,
                    key: Some(app.key.clone()),
                },
            );
        }
    }
    out.send("schelf.library", &entries);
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

pub fn run(out: &Sender, plan: Plan, cancel: Cancel, id: &str, name: &str) {
    let request = Request {
        key: plan.key.unwrap_or_else(|| id.to_owned()),
        title: name.to_owned(),
        members: Vec::new(),
        job: plan.job,
    };
    let queue = QUEUE
        .get()
        .expect("the operation queue starts before accepting jobs");
    if let Err(error) = queue.submit(request, cancel, |id| ACTIVE.store(id, Ordering::Release)) {
        out.send("schelf.finished", &json!({"error":error}));
    }
}
