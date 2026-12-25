mod fetcher;
mod imap;
mod jmap;
mod network;
pub mod ops;
mod push;
mod remote;
mod schedule;
mod worker;

use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use crossbeam_channel::Sender;
use luft_app::Events;
use parking_lot::Mutex;

use crate::accounts::{Account, Credentials, Login, Protocol, SignInError};
use crate::services::notify::Notifier;
use crate::store::Store;
pub use fetcher::BodyArrived;
use network::Network;
pub use ops::{Operation, Target};
use push::{Arrivals, Push};
use schedule::Schedule;
use worker::{Job, Queue};
pub use worker::{OutboxEvent, SyncStatus};

const STOP_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Clone)]
pub struct Shared {
    pub store: Store,
    pub events: Events,
    pub credentials: Credentials,
    pub notifier: Notifier,
    schedule: Schedule,
    network: Network,
    watched: Arc<AtomicBool>,
    sending: Arc<Mutex<HashSet<i64>>>,
    stopping: Arc<AtomicBool>,
}

struct Running {
    queue: Queue,
    worker: Option<JoinHandle<()>>,
    bodies: Sender<i64>,
    push: Push,
}

impl Running {
    fn refresh(&self) {
        self.push.kick();
        self.queue.refresh();
    }
}

#[derive(Clone)]
pub struct Engine {
    shared: Shared,
    running: Arc<Mutex<HashMap<i64, Running>>>,
}

impl Engine {
    pub fn new(store: Store, events: Events, credentials: Credentials, notifier: Notifier) -> Self {
        Self {
            shared: Shared {
                store,
                events,
                credentials,
                notifier,
                schedule: Schedule::new(),
                network: Network::new(),
                watched: Arc::default(),
                sending: Arc::default(),
                stopping: Arc::default(),
            },
            running: Arc::default(),
        }
    }

    pub fn start(&self) {
        for account in self.shared.store.accounts().unwrap_or_default() {
            self.add(account);
        }
        self.retry_outgoing();
        schedule::start(self.clone());
        network::start(self.clone());
    }

    pub fn add(&self, account: Account) {
        let id = account.id;
        let (queue, worker) = worker::spawn(account.clone(), self.shared.clone());
        let bodies = fetcher::spawn(account.clone(), self.shared.clone());
        let push = self.push(account, queue.arrivals());
        self.running.lock().insert(
            id,
            Running {
                queue,
                worker,
                bodies,
                push,
            },
        );
    }

    fn push(&self, account: Account, arrivals: Arrivals) -> Push {
        let credentials = self.shared.credentials.clone();
        let network = self.shared.network.clone();
        let name = format!("push-{}", account.id);
        match account.config.protocol.clone() {
            Protocol::Imap { .. } => Push::spawn(name, arrivals, network, move |watch| {
                imap::idle::listen(&account, &credentials, watch)
            }),
            Protocol::Jmap { session } => Push::spawn(name, arrivals, network, move |watch| {
                jmap::push::listen(&session, &account, &credentials, watch)
            }),
        }
    }

    /// Lets every account finish the job it is on, so the app ends without
    /// losing or repeating a send or a change on the server.
    pub fn stop(&self) {
        self.shared.stopping.store(true, Ordering::Release);
        let running = std::mem::take(&mut *self.running.lock());
        for account in running.values() {
            account.queue.post(Job::Stop);
        }
        let deadline = Instant::now() + STOP_TIMEOUT;
        for worker in running.into_values().filter_map(|account| account.worker) {
            while !worker.is_finished() && Instant::now() < deadline {
                std::thread::sleep(Duration::from_millis(25));
            }
        }
    }

    pub fn remove(&self, account: i64) {
        self.running.lock().remove(&account);
    }

    fn post(&self, account: i64, job: Job) {
        if let Some(running) = self.running.lock().get(&account) {
            running.queue.post(job);
        }
    }

    pub fn refresh(&self) {
        for running in self.running.lock().values() {
            running.refresh();
        }
        self.retry_outgoing();
        self.reschedule();
    }

    fn retry_outgoing(&self) {
        if let Err(error) = self.shared.store.retry_outgoing_now() {
            eprintln!("mailman: can't try sending again: {error}");
        }
    }

    pub fn set_watched(&self, watched: bool) {
        self.shared.watched.store(watched, Ordering::Release);
        if watched {
            for running in self.running.lock().values() {
                running.queue.post(Job::Watched);
            }
        }
    }

    pub fn reconnect(&self, account: i64) {
        if let Some(running) = self.running.lock().get(&account) {
            running.refresh();
        }
    }

    pub fn sync_mailbox(&self, account: i64, mailbox: i64) {
        self.post(account, Job::Mailbox(mailbox));
    }

    pub fn queue(&self, account: i64, operation: &Operation) -> Result<(), String> {
        self.shared.store.enqueue(account, operation)?;
        self.flush(account);
        Ok(())
    }

    pub fn flush(&self, account: i64) {
        self.post(account, Job::Flush);
    }

    pub fn request_body(&self, account: i64, id: i64) {
        if let Some(running) = self.running.lock().get(&account) {
            let _ = running.bodies.send(id);
        }
    }

    fn send_due(&self) -> Result<(), String> {
        for outgoing in self.shared.store.due_outgoing()? {
            if self.shared.sending.lock().insert(outgoing.id) {
                self.post(outgoing.account, Job::Send(outgoing));
            }
        }
        Ok(())
    }

    pub fn reschedule(&self) {
        self.shared.schedule.changed();
    }

    pub fn verify(account: &Account, login: Login) -> Result<(), SignInError> {
        match &account.config.protocol {
            Protocol::Imap { .. } => imap::connect(account, login).map(drop),
            Protocol::Jmap { session } => jmap::JmapRemote::connect(session, &login).map(drop),
        }
    }
}
