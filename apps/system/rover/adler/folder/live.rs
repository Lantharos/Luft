use std::collections::HashSet;
use std::path::PathBuf;
use std::pin::pin;
use std::time::{Duration, Instant};

use async_channel::{Receiver, Sender as Wakes};
use gio::glib;
use gio::prelude::*;
use gio::{Cancellable, File, FileMonitor, FileMonitorEvent, FileMonitorFlags, IOErrorEnum};
use serde::Serialize;

use super::entry::{Entry, image_path};
use super::listing::{Listing, Looks, Patch, concerns_vault, look};

/// How long a folder may take before it shows as loading.
const PATIENCE: Duration = Duration::from_millis(200);
/// How long to gather changes before showing them.
const GATHER: Duration = Duration::from_millis(40);
/// The least time between two rounds of changes.
const PACE: Duration = Duration::from_millis(200);
/// With more changes than this, reading the whole folder again is quicker.
const MANY: usize = 500;

#[derive(Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "lowercase")]
pub enum Failure {
    Denied,
    Missing,
    /// It's inside this encrypted folder.
    Locked(String),
    Disconnected(String),
    Other(String),
}

impl Failure {
    fn new(folder: &File, error: glib::Error) -> Self {
        let gone = matches!(
            error.kind::<IOErrorEnum>(),
            Some(IOErrorEnum::PermissionDenied | IOErrorEnum::NotFound)
        );
        if gone
            && let Some(path) = folder.path()
            && let Some(vault) = rover_lib::vaults::vault_of(&path)
        {
            return Self::Locked(File::for_path(vault).uri().into());
        }
        match error.kind::<IOErrorEnum>() {
            Some(IOErrorEnum::PermissionDenied) => Self::Denied,
            Some(IOErrorEnum::NotFound) => Self::Missing,
            Some(IOErrorEnum::NotMounted) => Self::Disconnected(error.message().to_owned()),
            _ => Self::Other(error.message().to_owned()),
        }
    }
}

/// What becomes known about a folder.
pub enum News<'a> {
    /// It takes a while to open.
    Waiting,
    Listed(Result<&'a Listing, Failure>),
    Changed(Patch<'a>),
    /// Files that may look different, even where their entries are the same.
    Touched(Vec<String>),
}

pub enum Wake {
    Changed(Option<PathBuf>),
    Refresh,
    /// Something was done in the folder, which shows by itself where changes are announced.
    Settled,
}

/// What the owner of a folder does for it.
pub trait Host: 'static {
    fn tell(&self, folder: &File, news: News);
    fn keeps(&self, _entry: &Entry) -> bool {
        true
    }
    /// Connects to the server a folder is on.
    fn connect(&self, _: &File, _: &Cancellable) -> impl Future<Output = Result<(), String>> {
        async { Err(String::new()) }
    }
}

/// A folder that is kept up to date for as long as this lives.
pub struct Live {
    cancel: Cancellable,
    task: glib::JoinHandle<()>,
    wakes: Wakes<Wake>,
}

impl Live {
    pub fn open(folder: File, host: impl Host) -> Self {
        let cancel = Cancellable::new();
        let (wakes, woken) = async_channel::unbounded();
        let follower = Follower {
            monitor: None,
            listing: None,
            cancel: cancel.clone(),
            wakes: wakes.clone(),
            folder,
            host,
        };
        let task = glib::MainContext::ref_thread_default().spawn_local(follower.follow(woken));
        Self {
            cancel,
            task,
            wakes,
        }
    }

    pub fn refresh(&self) {
        self.wake(Wake::Refresh);
    }

    pub fn wake(&self, wake: Wake) {
        let _ = self.wakes.try_send(wake);
    }
}

impl Drop for Live {
    fn drop(&mut self) {
        self.cancel.cancel();
        self.task.abort();
    }
}

struct Follower<H> {
    folder: File,
    monitor: Option<FileMonitor>,
    listing: Option<Listing>,
    cancel: Cancellable,
    wakes: Wakes<Wake>,
    host: H,
}

impl<H: Host> Follower<H> {
    async fn follow(mut self, woken: Receiver<Wake>) {
        self.read(true).await;
        let mut last = Instant::now();
        while let Ok(first) = woken.recv().await {
            if matches!(first, Wake::Changed(_)) {
                glib::timeout_future(GATHER.max(PACE.saturating_sub(last.elapsed()))).await;
            }
            let mut names = HashSet::new();
            let mut whole = false;
            let mut asked = false;
            for wake in std::iter::once(first).chain(std::iter::from_fn(|| woken.try_recv().ok())) {
                match wake {
                    Wake::Changed(Some(name)) => {
                        names.insert(name);
                    }
                    Wake::Changed(None) => whole = true,
                    Wake::Refresh => asked = true,
                    Wake::Settled => whole |= self.monitor.is_none(),
                }
            }
            self.touched(&names);
            if asked || whole || names.len() > MANY || self.listing.is_none() {
                self.read(asked).await;
            } else if !names.is_empty() {
                self.look_at(names).await;
            }
            last = Instant::now();
        }
    }

    /// Reads the whole folder. Something that turns out to be a file leads to the folder it's in.
    async fn read(&mut self, mut connect: bool) {
        let result = loop {
            if self.folder.is_native() {
                self.watch();
            }
            let (folder, cancel) = (self.folder.clone(), self.cancel.clone());
            let reading = gio::spawn_blocking(move || Listing::read(&folder, &cancel));
            let error = match self.patiently(reading).await {
                Ok(listing) => break Ok(listing),
                Err(error) => error,
            };
            if connect && error.matches(IOErrorEnum::NotMounted) {
                connect = false;
                self.host.tell(&self.folder, News::Waiting);
                if let Err(message) = self.host.connect(&self.folder, &self.cancel).await {
                    break Err(Failure::Disconnected(message));
                }
            } else if error.matches(IOErrorEnum::NotDirectory)
                && let Some(parent) = self.folder.parent()
            {
                self.folder = parent;
                self.monitor = None;
            } else {
                break Err(Failure::new(&self.folder, error));
            }
        };
        match result {
            Ok(mut listing) => {
                listing.retain(|entry| self.host.keeps(entry));
                self.watch();
                if self.listing.as_ref() != Some(&listing) {
                    let listing = self.listing.insert(listing);
                    self.host.tell(&self.folder, News::Listed(Ok(listing)));
                }
            }
            Err(failure) => {
                self.listing = None;
                self.host.tell(&self.folder, News::Listed(Err(failure)));
            }
        }
    }

    async fn patiently(
        &self,
        reading: gio::JoinHandle<Result<Listing, glib::Error>>,
    ) -> Result<Listing, glib::Error> {
        let mut reading = pin!(reading);
        let read = match glib::future_with_timeout(PATIENCE, reading.as_mut()).await {
            Ok(read) => read,
            Err(_) => {
                if self.listing.is_none() {
                    self.host.tell(&self.folder, News::Waiting);
                }
                reading.await
            }
        };
        read.expect("folder reading worker")
    }

    async fn look_at(&mut self, names: HashSet<PathBuf>) {
        let folder = self.folder.clone();
        let looks = gio::spawn_blocking(move || {
            (!concerns_vault(&folder, &names))
                .then(|| names.iter().map(|name| look(&folder, name)).collect())
        })
        .await
        .expect("file reading worker");
        let Some(mut looks): Option<Looks> = looks else {
            return self.read(false).await;
        };
        for look in looks.values_mut() {
            look.take_if(|entry| !self.host.keeps(entry));
        }
        if let Some(patch) = self
            .listing
            .as_mut()
            .and_then(|listing| listing.update(looks))
        {
            self.host.tell(&self.folder, News::Changed(patch));
        }
    }

    fn touched(&self, names: &HashSet<PathBuf>) {
        let paths: Vec<_> = names
            .iter()
            .filter_map(|name| image_path(&self.folder.child(name)))
            .collect();
        if !paths.is_empty() {
            self.host.tell(&self.folder, News::Touched(paths));
        }
    }

    fn watch(&mut self) {
        if self.monitor.is_some()
            || self
                .folder
                .path()
                .is_some_and(|path| rover_lib::vaults::inside_locked(&path))
        {
            return;
        }
        let Ok(monitor) = self
            .folder
            .monitor_directory(FileMonitorFlags::WATCH_MOVES, Cancellable::NONE)
        else {
            return;
        };
        let wakes = self.wakes.clone();
        let folder = self.folder.clone();
        let gathered = ["trash", "recent", "network"]
            .iter()
            .any(|scheme| folder.has_uri_scheme(scheme));
        monitor.connect_changed(move |_, file, other, event| {
            let name = |file: &File| {
                file.basename()
                    .filter(|_| !gathered && file.has_parent(Some(&folder)))
            };
            let _ = wakes.try_send(Wake::Changed(name(file)));
            if event == FileMonitorEvent::Renamed
                && let Some(other) = other
            {
                let _ = wakes.try_send(Wake::Changed(name(other)));
            }
        });
        self.monitor = Some(monitor);
    }
}

impl<H> Drop for Follower<H> {
    fn drop(&mut self) {
        if let Some(monitor) = &self.monitor {
            monitor.cancel();
        }
    }
}
