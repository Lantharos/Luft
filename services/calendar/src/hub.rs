use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};

use anyhow::Result;
use tokio::sync::Notify;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, ObjectPath};

use crate::bus::Calendars;
use crate::model::{Calendar, Known, Origin, State, ids};
use crate::paths::Paths;
use crate::store::{Objects, Settings, files};

pub const NAME: &str = "com.lantharos.Calendar1";
pub const PATH: &str = "/com/lantharos/Calendar1";

pub struct Hub {
    pub paths: Paths,
    pub poke: Notify,
    forced: AtomicBool,
    state: Mutex<State>,
    session: Connection,
}

fn local() -> Known {
    Known {
        id: ids::LOCAL.to_owned(),
        origin: Origin::Local,
        title: String::new(),
        color: None,
        writable: true,
    }
}

fn subscribed(id: &str, url: &str) -> Known {
    Known {
        id: id.to_owned(),
        origin: Origin::Subscription {
            url: url.to_owned(),
        },
        title: url::Url::parse(url)
            .ok()
            .and_then(|url| url.host_str().map(str::to_owned))
            .unwrap_or_default(),
        color: None,
        writable: false,
    }
}

fn contents(paths: &Paths, id: &str) -> Objects {
    let path = if id == ids::LOCAL {
        paths.local.clone()
    } else {
        paths.contents(id)
    };
    files::read::<Objects>(&path)
        .unwrap_or_else(|error| {
            eprintln!("{error:#}");
            Objects::default()
        })
        .parsed()
}

/// Everything kept on disk, so calendars show right away, also offline.
fn load(paths: &Paths) -> Result<State> {
    let settings: Settings = files::read(&paths.settings)?;
    let known: Vec<Known> = files::read(&paths.known()).unwrap_or_default();
    let mut calendars = vec![Calendar::new(local(), contents(paths, ids::LOCAL))];
    for known in known {
        let wanted = match &known.origin {
            Origin::Subscription { .. } => settings
                .subscriptions
                .iter()
                .any(|subscription| subscription.id == known.id),
            Origin::Account { .. } => true,
            Origin::Local => false,
        };
        if wanted {
            let objects = contents(paths, &known.id);
            calendars.push(Calendar::new(known, objects));
        }
    }
    for subscription in &settings.subscriptions {
        if !calendars
            .iter()
            .any(|calendar| calendar.id() == subscription.id)
        {
            calendars.push(Calendar::new(
                subscribed(&subscription.id, &subscription.url),
                Objects::default(),
            ));
        }
    }
    Ok(State {
        calendars,
        settings,
        ..State::default()
    })
}

impl Hub {
    pub fn new(paths: Paths, session: Connection) -> Result<Self> {
        let mut state = load(&paths)?;
        if state.claim_colors() {
            files::write(&paths.settings, &state.settings)?;
        }
        Ok(Self {
            state: Mutex::new(state),
            paths,
            poke: Notify::new(),
            forced: AtomicBool::new(false),
            session,
        })
    }

    pub fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().expect("calendars are never poisoned")
    }

    /// Brings every calendar up to date now, subscriptions too.
    pub fn refresh(&self) {
        self.forced.store(true, Ordering::Relaxed);
        self.poke.notify_one();
    }

    pub fn take_forced(&self) -> bool {
        self.forced.swap(false, Ordering::Relaxed)
    }

    pub fn save_settings(&self, state: &State) {
        if let Err(error) = files::write(&self.paths.settings, &state.settings) {
            eprintln!("Couldn't save the calendar settings: {error:#}");
        }
    }

    pub fn save_known(&self, state: &mut State) {
        if state.claim_colors() {
            self.save_settings(state);
        }
        let known: Vec<&Known> = state
            .calendars
            .iter()
            .map(|calendar| &calendar.known)
            .filter(|known| known.origin != Origin::Local)
            .collect();
        if let Err(error) = files::write(&self.paths.known(), &known) {
            eprintln!("Couldn't save the calendar list: {error:#}");
        }
    }

    pub fn save_contents(&self, calendar: &Calendar) {
        let path = if calendar.id() == ids::LOCAL {
            self.paths.local.clone()
        } else {
            self.paths.contents(calendar.id())
        };
        if let Err(error) = files::write(&path, &calendar.contents) {
            eprintln!("Couldn't save the events of {}: {error:#}", calendar.id());
        }
    }

    pub fn forget_contents(&self, calendar: &str) {
        files::remove(&self.paths.contents(calendar));
    }

    pub async fn changed(&self) {
        let emitter = SignalEmitter::from_parts(
            self.session.clone(),
            ObjectPath::from_static_str_unchecked(PATH),
        );
        if let Err(error) = Calendars::changed(&emitter).await {
            eprintln!("Couldn't announce a change: {error}");
        }
    }
}
