use std::collections::HashMap;
use std::sync::{
    Arc, Mutex, OnceLock, Weak,
    atomic::{AtomicU64, Ordering},
};

use luft_dbus::runtime;
use luft_software::task::Cancel;
use schelf_core::library::{InstalledApp, Source};
use schelf_core::operations::{Job, Outcome, Request};
use schelf_core::store::revocations::{self, Block};
use schelf_core::updates::AppUpdate;
use schelf_lib::native::{self, Activity, Notice, Queue};
use serde_json::json;

use crate::Sender;

static QUEUE: OnceLock<Queue> = OnceLock::new();
static WINDOWS: Mutex<Vec<Weak<Client>>> = Mutex::new(Vec::new());

pub struct Client {
    out: Sender,
    active: AtomicU64,
    updates: Mutex<HashMap<u64, Vec<String>>>,
}

impl Client {
    pub fn stop(&self) {
        stop(self.active.load(Ordering::Acquire));
    }
}

fn report(event: Activity<'_>) {
    let mut windows = WINDOWS.lock().unwrap();
    windows.retain(|window| {
        let Some(client) = window.upgrade() else {
            return false;
        };
        let out = &client.out;
        match &event {
            Activity::List(list) => out.send("schelf.activity", &list),
            Activity::Notice(Notice::Changed {
                id,
                progress: Some(progress),
                ..
            }) if *id == client.active.load(Ordering::Acquire) => {
                out.send("schelf.progress", progress)
            }
            Activity::Notice(Notice::Finished { id, outcome, error }) => {
                if let Some(keys) = client.updates.lock().unwrap().remove(id) {
                    if *outcome == Outcome::Done {
                        out.send("schelf.updated", &keys);
                    }
                } else if client
                    .active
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
        true
    });
}

pub fn start(out: Sender) -> Arc<Client> {
    let client = Arc::new(Client {
        out,
        active: AtomicU64::new(0),
        updates: Mutex::default(),
    });
    WINDOWS.lock().unwrap().push(Arc::downgrade(&client));
    let queue = QUEUE.get_or_init(|| {
        std::thread::spawn(native::integrate_apps);
        let queue = Queue::observe(report);
        let served = queue.clone();
        runtime::spawn(async move {
            if let Err(error) = native::serve(served).await {
                eprintln!("Schelf can't take operations from the command line: {error}");
            }
        });
        queue
    });
    queue.publish();
    client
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

pub async fn check() -> (serde_json::Value, Jobs) {
    let found = native::check_updates().await;
    let mut jobs = Jobs::new();
    if let Ok(updates) = &found {
        for item in &updates.apps {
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
    }
    (super::result(found), jobs)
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

fn request(plan: Plan, jobs: &Jobs, id: &str, name: &str) -> Request {
    let members = if matches!(plan.job, Job::UpdateSystemPackages | Job::UpdateDebs) {
        jobs.values()
            .filter(|other| {
                std::mem::discriminant(&other.job) == std::mem::discriminant(&plan.job)
                    && other.key != plan.key
            })
            .filter_map(|other| other.key.clone())
            .collect()
    } else {
        Vec::new()
    };
    Request {
        key: plan.key.unwrap_or_else(|| match &plan.job {
            Job::InstallStore { id, .. } => format!("schelf:{id}"),
            Job::InstallFlathub { id } => format!("flathub:{id}"),
            Job::InstallSystemPackages { packages } if packages.len() == 1 => {
                format!("system/{}", packages[0])
            }
            _ => id.to_owned(),
        }),
        title: name.to_owned(),
        members,
        job: plan.job,
    }
}

fn queue() -> &'static Queue {
    QUEUE
        .get()
        .expect("the operation queue starts before accepting jobs")
}

pub fn enqueue_update(
    client: &Client,
    plan: Plan,
    jobs: &Jobs,
    id: &str,
    name: &str,
) -> Result<(), String> {
    let request = request(plan, jobs, id, name);
    let keys: Vec<_> = std::iter::once(&request.key)
        .chain(&request.members)
        .cloned()
        .collect();
    if client
        .updates
        .lock()
        .unwrap()
        .values()
        .any(|pending| pending.contains(&request.key))
    {
        return Ok(());
    }
    queue().submit(request, Cancel::default(), |id| {
        client.updates.lock().unwrap().insert(id, keys);
    })?;
    Ok(())
}

pub fn run(client: &Client, plan: Plan, jobs: &Jobs, cancel: Cancel, id: &str, name: &str) {
    let request = request(plan, jobs, id, name);
    if let Err(error) = queue().submit(request, cancel, |id| {
        client.active.store(id, Ordering::Release)
    }) {
        client.out.send("schelf.finished", &json!({"error":error}));
    }
}
