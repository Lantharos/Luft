mod album;
mod cache;
mod child;
mod embedded;
mod generate;
mod photoshop;
mod priority;
mod raster;
mod sandbox;
mod seccomp;
mod system;

use std::collections::{HashMap, HashSet, VecDeque};
use std::path::PathBuf;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Once, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use parking_lot::{Condvar, Mutex};
use serde::Serialize;

pub use cache::{ThumbnailSize, private_root};
use child::Cancellation;
use generate::Ready;
pub use generate::preview;
pub use raster::dimensions;
pub use sandbox::confined;
use specta::Type;
use system::Registry;

const MAX_WORKERS: usize = 3;
const BATCH_WINDOW: Duration = Duration::from_millis(40);

#[derive(Serialize, Type)]
pub struct ThumbnailBatch {
    items: Vec<Ready>,
}

#[derive(Default)]
struct State {
    size: Option<ThumbnailSize>,
    queue: VecDeque<PathBuf>,
    running: HashMap<PathBuf, Arc<Cancellation>>,
}

impl State {
    fn cancel_running(&self, keep: impl Fn(&PathBuf) -> bool) {
        for (path, cancellation) in &self.running {
            if !keep(path) {
                cancellation.cancel();
            }
        }
    }
}

#[derive(Clone)]
pub struct Thumbnails {
    inner: Arc<Inner>,
}

pub struct Renderer {
    pub allows: fn(&std::path::Path) -> bool,
    pub render: fn(&std::path::Path, &str, u32) -> Option<image::RgbaImage>,
}

struct Inner {
    renderer: Option<Renderer>,
    state: Mutex<State>,
    available: Condvar,
    results: Sender<Ready>,
    registry: OnceLock<Registry>,
    workers: Once,
}

impl Thumbnails {
    #[cfg(feature = "sabine")]
    pub fn new(
        app_id: &str,
        events: crate::Events,
        ready_event: sabine::AppEvent<ThumbnailBatch>,
    ) -> Self {
        Self::with_renderer(app_id, None, move |batch| {
            events.emit(ready_event, batch);
        })
    }

    pub fn with_renderer(
        app_id: &str,
        renderer: Option<Renderer>,
        deliver: impl Fn(ThumbnailBatch) + Send + 'static,
    ) -> Self {
        cache::open(app_id);
        let (results, receiver) = mpsc::channel();
        let inner = Arc::new(Inner {
            state: Mutex::default(),
            available: Condvar::new(),
            results,
            renderer,
            registry: OnceLock::new(),
            workers: Once::new(),
        });
        thread::spawn(move || emit_batches(&receiver, deliver));
        Self { inner }
    }

    pub fn request(&self, paths: Vec<String>, size: ThumbnailSize) {
        self.inner.workers.call_once(|| self.spawn_workers());
        let mut state = self.inner.state.lock();
        let wanted: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
        if state.size != Some(size) {
            state.cancel_running(|_| false);
            state.size = Some(size);
        } else {
            let kept: HashSet<&PathBuf> = wanted.iter().collect();
            state.cancel_running(|path| kept.contains(path));
        }
        let queue = wanted
            .into_iter()
            .filter(|path| !state.running.contains_key(path))
            .collect();
        state.queue = queue;
        drop(state);
        self.inner.available.notify_all();
    }

    fn spawn_workers(&self) {
        let count = thread::available_parallelism()
            .map_or(1, |cores| cores.get() / 2)
            .clamp(1, MAX_WORKERS);
        for _ in 0..count {
            let inner = self.inner.clone();
            thread::spawn(move || {
                priority::lower_current_thread();
                inner.work();
            });
        }
    }
}

impl Inner {
    fn work(&self) {
        let registry = self.registry.get_or_init(Registry::load);
        loop {
            let (path, size, cancellation) = self.next_job();
            let ready =
                generate::thumbnail(&path, size, registry, &cancellation, self.renderer.as_ref());
            let current = {
                let mut state = self.state.lock();
                state.running.remove(&path);
                state.size == Some(size)
            };
            if let Some(ready) = ready.filter(|_| current) {
                let _ = self.results.send(ready);
            }
        }
    }

    fn next_job(&self) -> (PathBuf, ThumbnailSize, Arc<Cancellation>) {
        let mut state = self.state.lock();
        loop {
            if let Some(size) = state.size
                && let Some(path) = state.queue.pop_front()
            {
                let cancellation = Arc::default();
                state
                    .running
                    .insert(path.clone(), Arc::clone(&cancellation));
                return (path, size, cancellation);
            }
            self.available.wait(&mut state);
        }
    }
}

fn emit_batches(receiver: &Receiver<Ready>, deliver: impl Fn(ThumbnailBatch)) {
    while let Ok(first) = receiver.recv() {
        let mut items = vec![first];
        let deadline = Instant::now() + BATCH_WINDOW;
        loop {
            match receiver.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
                Ok(next) => items.push(next),
                Err(RecvTimeoutError::Timeout) => break,
                Err(RecvTimeoutError::Disconnected) => return,
            }
        }
        deliver(ThumbnailBatch { items });
    }
}
