//! Every machine the service knows, what each is doing, and the signals
//! that tell apps when that changes.

pub mod changing;
pub mod creating;
mod drives;
pub mod grants;
mod launching;
pub mod leaving;
pub mod lifecycle;
pub mod saving;
pub mod thumbnails;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use anyhow::Result;
use luft_machines::types::{Disk, Machine, Preparing, State, Usage};
use tokio::sync::{Notify, watch};
use zbus::Connection;
use zbus::object_server::SignalEmitter;

use crate::bus::{Machines, PATH};
use crate::config::Config;
use crate::error::gone;
use crate::files;
use crate::host::Host;
use crate::memory::usage::Sample;
use crate::paths::Paths;
use crate::qemu::run::Run;

/// What a sleeping machine, a snapshot or a sleeping copy had running: its
/// memory, what it was saved on, and whether its guest agent answered.
pub const SLEEP: &str = "sleep.state";
pub const SLEEP_SETUP: &str = "sleep-setup.toml";
pub const SLEEP_READY: &str = "sleep.ready";
pub const SLEEP_PARTIAL: &str = "sleep.partial";
/// The drive of a machine that starts fresh every time, while it runs.
pub const THROWAWAY: &str = "run.qcow2";
pub const DISK: &str = "disk.qcow2";
pub const THUMBNAIL: &str = "thumbnail.png";
/// The whole screen a machine slept or was kept with.
pub const SCREEN: &str = "screen.png";

pub struct Entry {
    pub config: Config,
    pub state: State,
    pub run: Option<Arc<Run>>,
    pub activity: Option<String>,
    pub preparing: Option<Preparing>,
    pub problem: Option<String>,
    pub usage: Option<Usage>,
    pub sampled: Option<Sample>,
    pub prepared: watch::Sender<bool>,
    pub lock: Arc<tokio::sync::Mutex<()>>,
}

impl Entry {
    pub fn new(config: Config, state: State) -> Self {
        Self {
            config,
            prepared: watch::Sender::new(state != State::Preparing),
            state,
            run: None,
            activity: None,
            preparing: None,
            problem: None,
            usage: None,
            sampled: None,
            lock: Arc::default(),
        }
    }
}

pub struct Hub {
    pub paths: Paths,
    pub host: Host,
    pub bus: Connection,
    machines: Mutex<HashMap<String, Entry>>,
    building: Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>,
    /// Held by every Luft machine being prepared, also one deleted meanwhile.
    pub preparations: tokio::sync::RwLock<()>,
    pub thumbnails: thumbnails::Thumbnails,
    pub grants: grants::Grants,
    pub quiet: Notify,
    /// Whether the computer runs short of memory.
    pub pressure: watch::Sender<bool>,
}

impl Hub {
    pub fn new(paths: Paths, host: Host, bus: Connection) -> Self {
        Self {
            paths,
            host,
            bus,
            machines: Mutex::default(),
            building: Mutex::default(),
            preparations: Default::default(),
            thumbnails: thumbnails::Thumbnails::default(),
            grants: grants::Grants::default(),
            quiet: Notify::new(),
            pressure: watch::Sender::new(false),
        }
    }

    /// Reads the machines kept on disk, and takes up those still running.
    /// One whose memory is saved can't have run since, so a QEMU left from
    /// putting it to sleep or waking it goes and it sleeps on.
    pub async fn load(self: &Arc<Self>) -> Result<()> {
        files::drive_folder(&self.paths.machines())?;
        std::fs::create_dir_all(self.paths.run(""))?;
        let folders: Vec<PathBuf> = std::fs::read_dir(self.paths.machines())?
            .filter_map(|entry| Some(entry.ok()?.path()))
            .filter(|path| path.is_dir())
            .collect();
        for folder in folders {
            let id = folder.file_name().unwrap().to_string_lossy().into_owned();
            let config = match Config::load(&folder) {
                Ok(config) => config,
                Err(error) => {
                    eprintln!("The machine {id} couldn't be read: {error:#}");
                    continue;
                }
            };
            let kind = config.kind;
            let state = if !folder.join(DISK).exists() {
                State::Preparing
            } else if folder.join(SLEEP).exists() {
                State::Asleep
            } else {
                State::Off
            };
            self.machines
                .lock()
                .unwrap()
                .insert(id.clone(), Entry::new(config, state));
            files::remove_file(&folder.join(SLEEP_PARTIAL))?;
            if state == State::Preparing {
                creating::prepare(self, &id, kind);
                continue;
            }
            let run = self.paths.run(&id);
            match Run::attach(&run).await {
                Ok(left) if state == State::Asleep => {
                    left.discard(&self.bus, &id).await;
                    files::remove(&run)?;
                }
                Ok(attached) => lifecycle::adopt(self, &id, attached).await,
                Err(_) => files::remove(&run)?,
            }
        }
        Ok(())
    }

    pub fn insert(&self, id: String, entry: Entry) {
        self.machines.lock().unwrap().insert(id, entry);
    }

    pub fn remove(&self, id: &str) -> Option<Entry> {
        self.machines.lock().unwrap().remove(id)
    }

    pub fn ids(&self) -> Vec<String> {
        let mut ids: Vec<(i64, String)> = self
            .machines
            .lock()
            .unwrap()
            .iter()
            .map(|(id, entry)| (entry.config.created, id.clone()))
            .collect();
        ids.sort();
        ids.into_iter().map(|(_, id)| id).collect()
    }

    /// Whether every machine kept on disk is known, so what none of them
    /// uses can go.
    pub fn knows_every_machine(&self) -> Result<bool> {
        let machines = self.machines.lock().unwrap();
        for entry in std::fs::read_dir(self.paths.machines())? {
            let entry = entry?;
            if entry.file_type()?.is_dir()
                && !machines.contains_key(entry.file_name().to_string_lossy().as_ref())
            {
                return Ok(false);
            }
        }
        Ok(true)
    }

    pub fn with<R>(&self, id: &str, change: impl FnOnce(&mut Entry) -> R) -> Result<R> {
        self.machines
            .lock()
            .unwrap()
            .get_mut(id)
            .map(change)
            .ok_or_else(gone)
    }

    pub fn config(&self, id: &str) -> Result<Config> {
        self.with(id, |entry| entry.config.clone())
    }

    pub fn state(&self, id: &str) -> Result<State> {
        self.with(id, |entry| entry.state)
    }

    pub fn run(&self, id: &str) -> Result<Option<Arc<Run>>> {
        self.with(id, |entry| entry.run.clone())
    }

    pub fn lock(&self, id: &str) -> Result<Arc<tokio::sync::Mutex<()>>> {
        self.with(id, |entry| entry.lock.clone())
    }

    /// Waits until a machine is deleted.
    pub async fn deleted(&self, id: &str) {
        if let Ok(mut prepared) = self.with(id, |entry| entry.prepared.subscribe()) {
            while prepared.changed().await.is_ok() {}
        }
    }

    /// Changes a machine's settings and keeps them.
    pub fn save(&self, id: &str, change: impl FnOnce(&mut Config)) -> Result<()> {
        let config = self.with(id, |entry| {
            change(&mut entry.config);
            entry.config.clone()
        })?;
        config.save(&self.paths.machine(id))
    }

    pub fn running(&self) -> usize {
        self.machines
            .lock()
            .unwrap()
            .values()
            .filter(|entry| entry.run.is_some() || entry.state == State::Preparing)
            .count()
    }

    /// Serializes work on what only one machine at a time should build, such
    /// as a template.
    pub fn building(&self, key: &str) -> Arc<tokio::sync::Mutex<()>> {
        self.building
            .lock()
            .unwrap()
            .entry(key.to_owned())
            .or_default()
            .clone()
    }

    pub fn view(&self, id: &str) -> Result<Machine> {
        let folder = self.paths.machine(id);
        let used = files::used(&folder);
        self.with(id, |entry| {
            let config = &entry.config;
            Machine {
                id: id.to_owned(),
                name: config.name.clone(),
                kind: config.kind,
                image: config.image.clone(),
                disc: config.disc.clone(),
                state: entry.state,
                origin: config.origin.clone(),
                activity: entry.activity.clone(),
                limits: config.limits,
                usage: entry.run.as_ref().and(entry.usage),
                disk: Disk {
                    used,
                    size: u64::from(config.disk_gb) * 1_000_000_000,
                },
                graphics: config.graphics,
                fresh: config.fresh,
                ready: entry.run.as_ref().is_some_and(|run| *run.ready.borrow()),
                snapshots: config.snapshots.clone(),
                preparing: entry.preparing.clone(),
                problem: entry.problem.clone(),
                account: config.account.clone(),
                seamless: config.seamless,
                created: config.created,
            }
        })
    }

    fn emitter(&self) -> SignalEmitter<'_> {
        SignalEmitter::new(&self.bus, PATH).expect("the service's path is valid")
    }

    /// Tells apps a machine changed.
    pub async fn changed(&self, id: &str) {
        let Ok(machine) = self.view(id) else {
            return;
        };
        let text = serde_json::to_string(&machine).expect("machines serialize");
        if let Err(error) = Machines::changed(&self.emitter(), id, &text).await {
            eprintln!("Couldn't tell apps {id} changed: {error}");
        }
        if self.running() == 0 {
            self.quiet.notify_waiters();
        }
    }

    pub async fn removed(&self, id: &str) {
        let _ = Machines::removed(&self.emitter(), id).await;
        if self.running() == 0 {
            self.quiet.notify_waiters();
        }
    }

    pub async fn thumbnail_changed(&self, id: &str) {
        let _ = Machines::thumbnail_changed(&self.emitter(), id).await;
    }

    /// Changes what a machine is doing and tells apps.
    pub async fn update(&self, id: &str, change: impl FnOnce(&mut Entry)) {
        if self.with(id, change).is_ok() {
            self.changed(id).await;
        }
    }
}
