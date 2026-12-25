use std::collections::VecDeque;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use crossbeam_channel::{Receiver, Sender, TryRecvError, select};
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

mod send;

pub use send::OutboxEvent;

use super::Shared;
use super::ops::{self, Operation};
use super::push::Arrivals;
use super::remote::{self, Connection, Context, Remote};
use crate::accounts::{Account, Protocol, SignInError};
use crate::events::{CHANGED, IDENTITIES, RETURNED, STATUS};
use crate::l10n::L10N;
use crate::mail::render;
use crate::protocols::Failure;
use crate::store::Store;
use crate::store::{Fetched, Inserted, Mailbox, Outgoing, Role, now};

const POLL: Duration = Duration::from_secs(5 * 60);
const POLL_WITH_PUSH: Duration = Duration::from_secs(30 * 60);
// After a failure, try again soon, then less often while it keeps failing
const FIRST_RETRY: Duration = Duration::from_secs(20);
const PREFETCH_BATCH: usize = 25;
const PREFETCH_MAX_SIZE: i64 = 512 * 1024;
const NOTIFY_WINDOW: i64 = 6 * 3600;
const GIVE_UP_AFTER: i64 = 5;

pub enum Job {
    Sync,
    Refresh,
    Arrived,
    Mailbox(i64),
    Flush,
    Send(Outgoing),
    Watched,
    Stop,
}

#[derive(Clone)]
pub struct Queue {
    jobs: Sender<Job>,
    arrivals: Arrivals,
    refreshing: Arc<AtomicBool>,
}

impl Queue {
    pub fn post(&self, job: Job) {
        let _ = self.jobs.send(job);
    }

    pub fn refresh(&self) {
        if !self.refreshing.swap(true, Ordering::AcqRel) {
            self.post(Job::Refresh);
        }
    }

    pub fn arrivals(&self) -> Arrivals {
        self.arrivals.clone()
    }
}

#[derive(Serialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum SyncState {
    Syncing,
    Ready,
    Error,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatus {
    account: i64,
    state: SyncState,
    message: Option<String>,
    signed_out: bool,
}

pub fn spawn(account: Account, shared: Shared) -> (Queue, Option<JoinHandle<()>>) {
    let (jobs, queued) = crossbeam_channel::unbounded();
    let (arrivals, arrived) = crossbeam_channel::bounded(1);
    let refreshing = Arc::new(AtomicBool::new(false));
    let live = Arc::new(AtomicBool::new(false));
    let worker = Worker {
        account,
        shared,
        queued,
        arrived,
        live: live.clone(),
        refreshing: refreshing.clone(),
        connection: None,
        signed_out: false,
        prefetch: VecDeque::new(),
        backfill: VecDeque::new(),
        backfilling: false,
        synced: None,
        retry_at: None,
        retry: FIRST_RETRY,
        deferred: VecDeque::new(),
    };
    let thread = std::thread::Builder::new()
        .name(format!("account-{}", worker.account.id))
        .spawn(move || worker.run())
        .ok();
    let queue = Queue {
        jobs,
        arrivals: Arrivals {
            sender: arrivals,
            live,
        },
        refreshing,
    };
    (queue, thread)
}

/// When to offer the server the drafts it has refused before, which stay on
/// this computer until it takes them.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Kept {
    Now,
    Later,
}

struct Worker {
    account: Account,
    shared: Shared,
    queued: Receiver<Job>,
    arrived: Receiver<()>,
    live: Arc<AtomicBool>,
    refreshing: Arc<AtomicBool>,
    connection: Option<Connection>,
    signed_out: bool,
    prefetch: VecDeque<Mailbox>,
    backfill: VecDeque<i64>,
    backfilling: bool,
    synced: Option<Instant>,
    retry_at: Option<Instant>,
    retry: Duration,
    deferred: VecDeque<Job>,
}

fn order(mailbox: &Mailbox) -> u8 {
    match mailbox.role {
        Some(Role::Inbox) => 0,
        Some(Role::Sent) => 1,
        Some(Role::Drafts) => 2,
        Some(Role::Archive | Role::All) => 3,
        None => 4,
        Some(Role::Junk) => 5,
        Some(Role::Trash) => 6,
    }
}

impl Worker {
    fn run(mut self) {
        loop {
            let job = if self.arrived.try_recv().is_ok() {
                Job::Arrived
            } else if let Some(job) = self.deferred.pop_front() {
                job
            } else if !self.prefetch.is_empty() || !self.backfill.is_empty() {
                match self.queued.try_recv() {
                    Ok(job) => job,
                    Err(TryRecvError::Empty) => {
                        self.idle_step();
                        continue;
                    }
                    Err(TryRecvError::Disconnected) => return,
                }
            } else {
                select! {
                    recv(self.arrived) -> arrival => match arrival {
                        Ok(()) => Job::Arrived,
                        Err(_) => return,
                    },
                    recv(self.queued) -> job => match job {
                        Ok(job) => job,
                        Err(_) => return,
                    },
                    default(self.until_sync()) => Job::Sync,
                }
            };
            if self.shared.stopping.load(Ordering::Acquire) {
                return;
            }
            self.handle(job);
        }
    }

    /// A server that says when mail arrives needs asking less often. Over IMAP
    /// that covers only the inbox, so the other folders are kept fresh while
    /// someone is looking.
    fn until_sync(&self) -> Duration {
        let covered = self.live.load(Ordering::Acquire)
            && (matches!(self.account.config.protocol, Protocol::Jmap { .. })
                || !self.shared.watched.load(Ordering::Acquire));
        let every = if covered { POLL_WITH_PUSH } else { POLL };
        self.retry_at
            .or(self.synced.map(|synced| synced + every))
            .map_or(Duration::ZERO, |at| {
                at.saturating_duration_since(Instant::now())
            })
    }

    fn status(&self, state: SyncState, message: Option<String>) {
        self.shared.events.emit(
            STATUS,
            SyncStatus {
                account: self.account.id,
                signed_out: self.signed_out && matches!(state, SyncState::Error),
                state,
                message,
            },
        );
    }

    fn changed(&self) {
        self.shared.events.emit(CHANGED, self.account.id);
    }

    fn connect(&mut self) -> Result<&mut Box<dyn Remote>, String> {
        if !self.connection.as_ref().is_some_and(Connection::current) {
            let connected = remote::connect(&self.account, &self.shared.credentials);
            self.signed_out = matches!(connected, Err(SignInError::Refused(_)));
            self.connection = Some(connected?);
        }
        Ok(&mut self.connection.as_mut().expect("connected above").remote)
    }

    fn fail(&mut self, error: String) {
        self.connection = None;
        self.retry_at = Some(Instant::now() + self.shared.network.patience(self.retry));
        self.retry = (self.retry * 2).min(POLL);
        self.status(SyncState::Error, Some(error));
    }

    fn handle(&mut self, job: Job) {
        match job {
            Job::Sync => self.syncing(Self::sync_all),
            Job::Refresh => {
                self.refreshing.store(false, Ordering::Release);
                self.connection = None;
                self.syncing(Self::sync_all);
            }
            Job::Arrived => self.syncing(Self::sync_arrivals),
            Job::Mailbox(id) => self.syncing(|worker| worker.sync_one(id)),
            Job::Flush => self.syncing(|worker| worker.flush(Kept::Later)),
            Job::Send(outgoing) => self.send(&outgoing),
            Job::Watched | Job::Stop => {}
        }
    }

    fn syncing(&mut self, work: impl Fn(&mut Self) -> Result<(), String>) {
        let reused = self.connection.is_some();
        let mut result = work(self);
        if result.is_err() && reused {
            self.connection = None;
            result = work(self);
        }
        match result {
            Ok(()) => {
                self.retry = FIRST_RETRY;
                self.retry_at = None;
                self.status(SyncState::Ready, None);
            }
            Err(error) => self.fail(error),
        }
    }

    fn with_remote<T, E: From<Failure>>(
        &mut self,
        work: impl FnOnce(&mut dyn Remote, &Context) -> Result<T, E>,
    ) -> Result<T, E> {
        let store = self.shared.store.clone();
        let account = self.account.clone();
        let events = self.shared.events.clone();
        let notifier = self.shared.notifier.clone();
        let changed = move || {
            events.emit(CHANGED, account.id);
        };
        let arrived = |mailbox: &Mailbox, inserted: &[Inserted]| {
            if mailbox.role != Some(Role::Inbox) || inserted.is_empty() {
                return;
            }
            let since = (now() - NOTIFY_WINDOW).max(account.added);
            let ids: Vec<i64> = inserted.iter().map(|message| message.id).collect();
            if let Ok(notable) = store.notable(&ids, since, &store.settings()) {
                notifier.new_mail(&notable);
            }
        };
        let account = self.account.clone();
        let remote = self.connect().map_err(Failure::Lost)?;
        let context = Context {
            store: &store,
            account: &account,
            changed: &changed,
            arrived: &arrived,
        };
        work(remote.as_mut(), &context)
    }

    fn sync_all(&mut self) -> Result<(), String> {
        self.status(SyncState::Syncing, None);
        self.flush(Kept::Now)?;
        for mailbox in self.folders()? {
            if self.shared.stopping.load(Ordering::Acquire) {
                return Ok(());
            }
            self.sync_mailbox(&mailbox)?;
            if self.arrived.try_recv().is_ok() {
                self.sync_arrivals()?;
            }
            self.run_waiting()?;
        }
        self.synced = Some(Instant::now());
        self.shared.schedule.changed();
        self.shared.store.optimize()
    }

    /// What the person is waiting for doesn't queue behind the other folders.
    fn run_waiting(&mut self) -> Result<(), String> {
        while let Ok(job) = self.queued.try_recv() {
            match job {
                Job::Send(outgoing) => self.send(&outgoing),
                Job::Flush => self.flush(Kept::Later)?,
                Job::Mailbox(id) => self.sync_one(id)?,
                later => self.deferred.push_back(later),
            }
        }
        Ok(())
    }

    fn sync_arrivals(&mut self) -> Result<(), String> {
        self.flush(Kept::Later)?;
        let watched = match self.account.config.protocol {
            Protocol::Imap { .. } => self
                .shared
                .store
                .mailbox_with_role(self.account.id, Role::Inbox)?
                .into_iter()
                .collect(),
            Protocol::Jmap { .. } => self.folders()?,
        };
        for mailbox in watched {
            self.sync_mailbox(&mailbox)?;
        }
        Ok(())
    }

    fn folders(&mut self) -> Result<Vec<Mailbox>, String> {
        let mut mailboxes = self.with_remote(|remote, context| remote.folders(context))?;
        if self.with_remote(|remote, context| remote.identities(context))? {
            self.shared.events.emit(IDENTITIES, self.account.id);
        }
        mailboxes.retain(|mailbox| mailbox.selectable);
        mailboxes.sort_by_key(order);
        self.changed();
        Ok(mailboxes)
    }

    fn sync_one(&mut self, id: i64) -> Result<(), String> {
        let Some(mailbox) = self.shared.store.mailbox(id)? else {
            return Ok(());
        };
        self.flush(Kept::Later)?;
        self.sync_mailbox(&mailbox)
    }

    fn sync_mailbox(&mut self, mailbox: &Mailbox) -> Result<(), String> {
        self.with_remote(|remote, context| remote.sync(context, mailbox))?;
        self.queue_backfill(mailbox.id)?;
        if !self.prefetch.iter().any(|queued| queued.id == mailbox.id) {
            self.prefetch.push_back(mailbox.clone());
        }
        self.changed();
        Ok(())
    }

    /// Makes the changes waiting for the server, oldest first. A lost
    /// connection stops here and leaves the rest for the next one; only what
    /// the server refuses again and again is given up on.
    fn flush(&mut self, kept: Kept) -> Result<(), String> {
        let mut queued = self.shared.store.queued(self.account.id)?;
        if kept == Kept::Later {
            queued.retain(|item| item.attempts < GIVE_UP_AFTER);
        }
        if queued.is_empty() {
            return Ok(());
        }
        let mut returned = Vec::new();
        for item in queued {
            let Ok(operation) = serde_json::from_str::<Operation>(&item.operation) else {
                self.shared.store.dequeue(item.id)?;
                continue;
            };
            match self.with_remote(|remote, context| remote.apply(context, &operation)) {
                Ok(()) => self.shared.store.dequeue(item.id)?,
                Err(Failure::Lost(error)) => return Err(error),
                Err(Failure::Refused(error)) if item.attempts + 1 < GIVE_UP_AFTER => {
                    self.shared.store.attempted(item.id)?;
                    return Err(error);
                }
                Err(Failure::Refused(error)) if matches!(operation, Operation::Draft { .. }) => {
                    if item.attempts + 1 == GIVE_UP_AFTER {
                        self.shared.events.emit(
                            RETURNED,
                            t!(L10N, "mailman-error-draft-not-uploaded", error = error),
                        );
                    }
                    self.shared.store.attempted(item.id)?;
                }
                Err(Failure::Refused(error)) => {
                    self.shared.store.dequeue(item.id)?;
                    match ops::give_up(&self.shared.store, &operation, &error)? {
                        Some(gave_up) => {
                            self.shared.events.emit(RETURNED, gave_up.message);
                            returned.extend(gave_up.resync);
                        }
                        None => self.status(SyncState::Error, Some(error)),
                    }
                }
            }
        }
        self.changed();
        for mailbox in returned {
            if let Some(mailbox) = self.shared.store.mailbox(mailbox)? {
                self.sync_mailbox(&mailbox)?;
            }
        }
        Ok(())
    }

    fn fetch(&mut self, mailbox: &Mailbox, wanted: &[(i64, String)]) -> Result<usize, String> {
        let bodies = self.with_remote(|remote, _| remote.bodies(mailbox, wanted))?;
        keep(&self.shared.store, &bodies)?;
        Ok(bodies.len())
    }

    fn queue_backfill(&mut self, id: i64) -> Result<(), String> {
        let pending = self
            .shared
            .store
            .mailbox(id)?
            .is_some_and(|mailbox| mailbox.backfill.is_some());
        if pending && !self.backfill.contains(&id) {
            self.backfill.push_back(id);
        }
        Ok(())
    }

    fn idle_step(&mut self) {
        self.backfilling = !self.backfilling || self.prefetch.is_empty();
        match self.backfill.front().copied() {
            Some(id) if self.backfilling => {
                if let Err(error) = self.backfill_step(id) {
                    self.backfill.clear();
                    self.fail(error);
                }
            }
            _ => self.prefetch_step(),
        }
    }

    fn backfill_step(&mut self, id: i64) -> Result<(), String> {
        let mailbox = self
            .shared
            .store
            .mailbox(id)?
            .filter(|mailbox| mailbox.backfill.is_some());
        let Some(mailbox) = mailbox else {
            self.backfill.pop_front();
            return self.shared.store.optimize();
        };
        self.with_remote(|remote, context| remote.backfill(context, &mailbox))?;
        if !self.prefetch.iter().any(|queued| queued.id == mailbox.id) {
            self.prefetch.push_back(mailbox);
        }
        self.changed();
        Ok(())
    }

    fn prefetch_step(&mut self) {
        let Some(mailbox) = self.prefetch.front().cloned() else {
            return;
        };
        let wanted = self
            .shared
            .store
            .missing_bodies(mailbox.id, PREFETCH_BATCH, PREFETCH_MAX_SIZE)
            .unwrap_or_default();
        if wanted.is_empty() {
            self.prefetch.pop_front();
            return;
        }
        match self.fetch(&mailbox, &wanted) {
            Ok(fetched) if fetched > 0 => self.changed(),
            Ok(_) => {
                self.prefetch.pop_front();
            }
            Err(_) => {
                self.connection = None;
                self.prefetch.clear();
            }
        }
    }
}

pub fn keep(store: &Store, bodies: &[(i64, Vec<u8>)]) -> Result<(), String> {
    let fetched: Vec<Fetched> = bodies
        .iter()
        .map(|(id, raw)| {
            let indexed = render::index(raw);
            Fetched {
                id: *id,
                raw: raw.clone(),
                snippet: indexed.snippet,
                text: indexed.text,
            }
        })
        .collect();
    store.save_bodies(&fetched)
}
