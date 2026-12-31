use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock, Weak};

use luft_dbus::runtime;
use luft_software::task::Cancel;
use schelf_core::library::{InstalledApp, Source};
use schelf_core::operations::{Job, Outcome, Request};
use schelf_core::store::revocations::{self, Block};
use schelf_core::updates::AppUpdate;
use schelf_lib::native::{self, Activity, Notice, Queue};

use crate::Sender;

static QUEUE: OnceLock<Queue> = OnceLock::new();
static WINDOWS: Mutex<Vec<Weak<Client>>> = Mutex::new(Vec::new());

pub struct Client {
    out: Sender,
    pending: Mutex<HashMap<u64, Pending>>,
}

struct Pending {
    command: String,
    keys: Vec<String>,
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
            Activity::Notice(Notice::Finished { id, outcome, .. }) => {
                let pending = client.pending.lock().unwrap().remove(id);
                if *outcome == Outcome::Done {
                    match pending {
                        Some(job) if job.command.starts_with("update/") => {
                            out.send("schelf.updated", &job.keys)
                        }
                        Some(job) => {
                            out.send("schelf.finished", &serde_json::json!({"key":job.command}))
                        }
                        None => out.send("schelf.external", id),
                    }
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
        pending: Mutex::default(),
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
pub struct Entry<'a> {
    #[serde(flatten)]
    app: &'a InstalledApp,
    removable: bool,
    block: Option<Block>,
}

pub fn inventory(apps: &[InstalledApp]) -> (Vec<Entry<'_>>, Jobs) {
    let mut jobs = Jobs::new();
    let list = revocations::current();
    let mut entries = Vec::with_capacity(apps.len());
    for app in apps {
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
                Plan::new(job, Some(app.key.clone())),
            );
        }
    }
    (entries, jobs)
}

pub async fn check() -> (serde_json::Value, Jobs) {
    let found = native::check_updates().await;
    let mut jobs = Jobs::new();
    if let Ok(updates) = &found {
        for item in &updates.apps {
            if let Some(job) = update(item) {
                jobs.insert(
                    format!("update/{}", item.key),
                    Plan::new(job, Some(item.key.clone())),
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
    members: Vec<String>,
}

impl Plan {
    pub fn new(job: Job, key: Option<String>) -> Self {
        Self {
            job,
            key,
            members: Vec::new(),
        }
    }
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
        plan.members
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

/// Updates several Flatpaks of one installation as one job, which downloads what they share once.
fn together(plans: &[Plan]) -> Option<Plan> {
    let mut plans = plans.iter().cloned();
    let mut batch = plans.next()?;
    for plan in plans {
        let (
            Job::UpdateFlatpaks {
                installation,
                references,
            },
            Job::UpdateFlatpaks {
                installation: other,
                references: more,
            },
        ) = (&mut batch.job, plan.job)
        else {
            return None;
        };
        if *installation != other {
            return None;
        }
        references.extend(more);
        batch.members.extend(plan.key);
    }
    Some(batch)
}

pub fn enqueue_updates(
    client: &Client,
    plans: &[Plan],
    jobs: &Jobs,
    command: &str,
    name: &str,
) -> Result<u64, String> {
    let plan = together(plans).ok_or_else(luft_software::http::missing)?;
    enqueue(client, plan, jobs, command, name)
}

pub fn enqueue(
    client: &Client,
    plan: Plan,
    jobs: &Jobs,
    command: &str,
    name: &str,
) -> Result<u64, String> {
    let request = request(plan, jobs, command, name);
    if let Some((&id, _)) = client
        .pending
        .lock()
        .unwrap()
        .iter()
        .find(|(_, job)| job.keys.contains(&request.key))
    {
        return Ok(id);
    }
    let pending = Pending {
        command: command.to_owned(),
        keys: std::iter::once(&request.key)
            .chain(&request.members)
            .cloned()
            .collect(),
    };
    let queue = QUEUE
        .get()
        .expect("the operation queue starts before accepting jobs");
    queue.submit(request, Cancel::default(), |id| {
        client.pending.lock().unwrap().insert(id, pending);
    })
}
