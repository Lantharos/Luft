mod jobs;
pub mod plans;

use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::sync::OnceLock;

use adler::{App, Channel, Event, State, Topic, Type, blocking, command};
use luft_dbus::runtime;
use luft_software::http::missing;
use luft_software::progress::Progress;
use schelf_core::operations::Outcome;
use schelf_lib::{Notice, Operation, Queue, Updates};
use serde::Serialize;

use super::{lasting, library, preview};
pub use jobs::removal;
use jobs::update;
use plans::{OPENED, Plan, Plans};

static QUEUE: OnceLock<Queue> = OnceLock::new();

/// Everything being installed, updated or removed, and what failed to be.
pub static OPERATIONS: Topic<Vec<Operation>> = Topic::new("operations").from_setup();

/// Work that's done.
#[derive(Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Finished {
    /// The apps with these keys were updated.
    Updated { keys: Vec<String> },
    /// What this plan offered was done.
    Ran { plan: String },
    /// Another window or the command line did something.
    Elsewhere,
}

pub static FINISHED: Event<Finished> = Event::new("finished");

/// Work this window asked for.
struct Pending {
    plan: String,
    keys: Vec<String>,
}

/// What this window asked for and watches.
#[derive(Default)]
pub struct Jobs {
    pending: RefCell<HashMap<u64, Pending>>,
    followers: RefCell<HashMap<u64, Vec<Channel<Progress>>>>,
    /// Counts the times updates were looked up.
    revision: Cell<u32>,
}

pub fn start(app: &App) {
    app.manage(Jobs::default());
    if preview::on() {
        return app.send(&OPERATIONS, &Vec::new());
    }
    let mut notices = QUEUE.get_or_init(open).listen();
    let app = app.clone();
    adler::spawn(async move {
        while let Some(notice) = notices.recv().await {
            heard(&app, notice);
        }
    });
}

/// Starts the work of this process, which the command line can add to.
fn open() -> Queue {
    std::thread::spawn(schelf_lib::integrate_apps);
    let queue = Queue::start();
    let served = queue.clone();
    runtime::spawn(async move {
        if let Err(error) = schelf_lib::serve(served).await {
            eprintln!("Schelf can't take operations from the command line: {error}");
        }
    });
    queue
}

fn queue() -> Result<&'static Queue, String> {
    QUEUE.get().ok_or_else(missing)
}

/// Waits until nothing is being done any more.
pub fn settle() {
    if let Some(queue) = QUEUE.get() {
        queue.wait_until_settled();
    }
}

fn heard(app: &App, notice: Notice) {
    let jobs = app.state::<Jobs>();
    match notice {
        Notice::Listed(operations) => app.send(&OPERATIONS, &operations),
        Notice::Changed { id, progress, .. } => {
            if let Some(progress) = progress {
                for follower in jobs.followers.borrow().get(&id).into_iter().flatten() {
                    follower.send(progress);
                }
            }
        }
        Notice::Finished { id, outcome, .. } => {
            jobs.followers.borrow_mut().remove(&id);
            let pending = jobs.pending.borrow_mut().remove(&id);
            if outcome == Outcome::Done {
                library::refresh(app);
                app.emit(
                    &FINISHED,
                    match pending {
                        Some(Pending { plan, keys }) if plan.starts_with("update/") => {
                            Finished::Updated { keys }
                        }
                        Some(Pending { plan, .. }) => Finished::Ran { plan },
                        None => Finished::Elsewhere,
                    },
                );
            }
        }
    }
}

/// Adds work to the queue, unless this window is waiting for the same already.
fn submit(app: &App, plan: Plan, id: &str, title: String) -> Result<u64, String> {
    let queue = queue()?;
    let request = app.state::<Plans>().request(plan, id, title);
    let jobs = app.state::<Jobs>();
    let mut pending = jobs.pending.borrow_mut();
    if let Some((&id, _)) = pending
        .iter()
        .find(|(_, job)| job.keys.contains(&request.key))
    {
        return Ok(id);
    }
    let keys = std::iter::once(&request.key)
        .chain(&request.members)
        .cloned()
        .collect();
    let number = queue.submit(request);
    let plan = id.to_owned();
    pending.insert(number, Pending { plan, keys });
    Ok(number)
}

/// Does what a page offers as `plan`, and gives the number of the work.
#[command]
pub async fn run(
    app: App,
    plans: State<Plans>,
    plan: String,
    title: String,
) -> Result<u64, String> {
    let offered = if plan == OPENED {
        let parcel = plans.opened().ok_or_else(missing)?;
        blocking(move || parcel.approved()).await?
    } else {
        plans.get(&plan).ok_or_else(missing)?
    };
    submit(&app, offered, &plan, title)
}

/// The updates found, and which look at them it was.
#[derive(Serialize, Type)]
pub struct Found {
    pub revision: u32,
    #[serde(flatten)]
    updates: Updates,
}

/// Looks for updates of everything that's installed.
#[command]
pub async fn check_updates(jobs: State<Jobs>, plans: State<Plans>) -> Result<Found, String> {
    preview::refuse()?;
    let updates = lasting(schelf_lib::check_updates()).await?;
    plans.replace(
        "update/",
        updates.apps.iter().filter_map(|item| {
            let plan = Plan::new(update(item)?, Some(item.key.clone()));
            Some((format!("update/{}", item.key), plan))
        }),
    );
    let revision = jobs.revision.get() + 1;
    jobs.revision.set(revision);
    Ok(Found { revision, updates })
}

/// Starts these updates as one piece of work, as long as they're from the last look.
#[command]
pub fn start_updates(
    app: App,
    jobs: State<Jobs>,
    plans: State<Plans>,
    revision: u32,
    updates: Vec<String>,
    title: String,
) -> Result<(), String> {
    if revision != jobs.revision.get() {
        return Ok(());
    }
    let plan = Plan::together(plans.updates(&updates)).ok_or_else(missing)?;
    submit(&app, plan, &updates[0], title).map(drop)
}

/// Says how far a piece of work has come, until it's done.
#[command]
pub fn follow_operation(
    jobs: State<Jobs>,
    id: u64,
    progress: Channel<Progress>,
) -> Result<(), String> {
    if let Some(current) = queue()?.progress(id) {
        progress.send(current);
    }
    let mut followers = jobs.followers.borrow_mut();
    followers.entry(id).or_default().push(progress);
    Ok(())
}

/// Stops a piece of work, or forgets one that failed.
#[command]
pub fn stop_operation(id: u64) -> Result<(), String> {
    queue()?.stop(id);
    Ok(())
}
