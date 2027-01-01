mod sampler;

use std::path::PathBuf;
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use parking_lot::{Condvar, Mutex};
use serde::{Deserialize, Serialize};

use crate::system::{Devices, System, Tick};
use crate::tasks::apps::{OpenWindows, Scopes, members};
use crate::tasks::control::{self, ListedProcess, Signal};
use crate::tasks::groups::{Entry, unit_path};
use crate::tasks::{Catalog, Wait};

const SHORTEST_INTERVAL: Duration = Duration::from_millis(100);

/// What the window shows, and so what has to be measured.
#[derive(Clone, Default, PartialEq, Deserialize)]
pub struct View {
    page: String,
    visible: bool,
    expanded: Vec<String>,
    system: bool,
    everything: bool,
    disk: bool,
    gpu: bool,
}

impl View {
    /// Whether this needs tasks that weren't listed before.
    fn enters(&self, before: &Self) -> bool {
        self.visible
            && (!before.visible
                || before.page != self.page
                || before.expanded != self.expanded
                || before.system != self.system
                || before.everything != self.everything)
    }
}

/// Something that was measured.
pub enum Reading<'a> {
    Devices(&'a Devices),
    Tick(&'a Tick),
    Tasks(Tasks<'a>),
    Waits(&'a [Wait]),
}

/// What runs. A part that's left out stays as it was.
#[derive(Serialize)]
pub struct Tasks<'a> {
    #[serde(skip_serializing_if = "Option::is_none")]
    entries: Option<&'a [Entry]>,
    /// What changed about the processes that are listed.
    #[serde(skip_serializing_if = "Option::is_none")]
    catalog: Option<&'a Catalog>,
    /// How much every listed process uses, one after the other.
    #[serde(skip_serializing_if = "Option::is_none")]
    rows: Option<&'a [f32]>,
}

#[derive(Clone)]
struct Control {
    view: View,
    interval: Duration,
    changed: bool,
    entering: bool,
}

struct Shared {
    control: Mutex<Control>,
    scopes: Mutex<Scopes>,
    windows: OpenWindows,
    wake: Condvar,
}

/// An app by its key, or single processes.
#[derive(Deserialize)]
#[serde(untagged)]
pub enum Target {
    App { app: String },
    Processes { processes: Vec<ListedProcess> },
}

#[derive(Clone)]
pub struct Monitor(Arc<Shared>);

impl Monitor {
    /// Measures what the window shows on a thread of its own, once something is shown.
    pub fn start(
        interval: Duration,
        publish: impl Fn(Reading<'_>) + Send + 'static,
    ) -> std::io::Result<Self> {
        let system = System::new()?;
        publish(Reading::Devices(&system.devices()));
        let shared = Arc::new(Shared {
            control: Mutex::new(Control {
                view: View::default(),
                interval: interval.max(SHORTEST_INTERVAL),
                changed: false,
                entering: false,
            }),
            scopes: Mutex::new(Scopes::new()),
            windows: OpenWindows::default(),
            wake: Condvar::new(),
        });
        shared.windows.follow();
        let monitor = Self(Arc::clone(&shared));
        thread::Builder::new()
            .name("barometer-sampler".into())
            .spawn(move || sampler::run(&shared, &publish, system))?;
        Ok(monitor)
    }

    pub fn view(&self, view: View) {
        self.change(|control| {
            control.entering |= view.enters(&control.view);
            control.view = view;
        });
    }

    pub fn set_interval(&self, interval: Duration) {
        self.change(|control| control.interval = interval.max(SHORTEST_INTERVAL));
    }

    fn change(&self, change: impl FnOnce(&mut Control)) {
        let mut control = self.0.control.lock();
        change(&mut control);
        control.changed = true;
        self.0.wake.notify_one();
    }

    pub fn signal(&self, target: &Target, signal: Signal) -> Result<(), String> {
        match target {
            Target::App { app } => control::signal_scopes(&self.scopes_of(app), signal),
            Target::Processes { processes } => control::signal_processes(processes, signal),
        }
    }

    /// Asks an app to quit, and ends it when it hasn't after a while.
    pub fn stop(&self, app: &str) -> Result<(), String> {
        control::stop_scopes(self.scopes_of(app))
    }

    pub fn set_priority(&self, target: &Target, nice: i32) -> Result<(), String> {
        match target {
            Target::App { app } => {
                let scopes = self.scopes_of(app);
                let pids: Vec<u32> = scopes.iter().flat_map(|scope| members(scope)).collect();
                control::renice(&pids, nice)
            }
            Target::Processes { processes } => control::renice_processes(processes, nice),
        }
    }

    fn scopes_of(&self, app: &str) -> Vec<PathBuf> {
        if let Some(path) = unit_path(app) {
            return vec![path];
        }
        let mut scopes = self.0.scopes.lock();
        let names: Vec<String> = scopes
            .names()
            .into_iter()
            .filter(|name| scopes.app_of(name).as_deref() == Some(app))
            .collect();
        names.iter().map(|name| scopes.path(name)).collect()
    }
}
