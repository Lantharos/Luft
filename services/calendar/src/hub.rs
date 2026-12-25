use std::iter;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};

use anyhow::Result;
use tokio::sync::Notify;

use crate::model::{Calendar, Known, Origin, State, ids};
use crate::paths::Paths;
use crate::sources::{Reach, Reaching, blocking};
use crate::store::{Choice, Data, Object, Objects, Settings, files};

pub const NAME: &str = "com.lantharos.Calendar1";
pub const PATH: &str = "/com/lantharos/Calendar1";

pub struct Hub {
    pub paths: Paths,
    pub poke: Notify,
    /// Held while an event is written, so changes to one follow each other.
    pub writing: tokio::sync::Mutex<()>,
    forced: AtomicBool,
    unannounced: Notify,
    state: Mutex<State>,
    reaching: Reaching,
}

fn local(id: &str) -> Known {
    Known {
        id: id.to_owned(),
        origin: Origin::Local,
        title: String::new(),
        color: None,
        writable: true,
        addresses: Vec::new(),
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
        addresses: Vec::new(),
    }
}

fn contents(path: &Path) -> Objects {
    files::read::<Objects>(path)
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
    let mut calendars: Vec<Calendar> = iter::once(ids::LOCAL)
        .chain(settings.added.iter().map(String::as_str))
        .map(|id| Calendar::new(local(id), contents(&paths.kept(id))))
        .collect();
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
            let objects = contents(&paths.contents(&known.id));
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
    pub fn new(paths: Paths, reaching: Reaching) -> Result<Self> {
        let mut state = load(&paths)?;
        if state.claim_colors() {
            files::write(&paths.settings, &state.settings)?;
        }
        Ok(Self {
            state: Mutex::new(state),
            paths,
            poke: Notify::new(),
            writing: tokio::sync::Mutex::new(()),
            forced: AtomicBool::new(false),
            unannounced: Notify::new(),
            reaching,
        })
    }

    pub fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().expect("calendars are never poisoned")
    }

    pub async fn reach(&self, account: &str) -> Result<Reach> {
        (self.reaching)(account.to_owned()).await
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
        let path = self.paths.contents(calendar.id());
        if let Err(error) = files::write(&path, &calendar.contents) {
            eprintln!("Couldn't save the events of {}: {error:#}", calendar.id());
        }
    }

    /// Drops the calendars that are `gone` from their accounts, with what's cached of them.
    pub fn forget(&self, state: &mut State, gone: impl Fn(&Calendar) -> bool) {
        for calendar in state.calendars.extract_if(.., |calendar| gone(calendar)) {
            files::remove(&self.paths.contents(calendar.id()));
        }
    }

    /// Adds a calendar that's only on this computer and returns its id.
    pub fn add_local(&self, title: &str, color: String) -> String {
        let id = ids::random();
        let mut state = self.state();
        state
            .calendars
            .push(Calendar::new(local(&id), Objects::default()));
        state.settings.added.push(id.clone());
        state.settings.choices.insert(
            id.clone(),
            Choice {
                title: Some(title.to_owned()),
                color: Some(color),
                hidden: false,
            },
        );
        self.save_settings(&state);
        drop(state);
        self.changed();
        id
    }

    /// Puts `new` in place of what a calendar holds at `href`. What's kept on
    /// this computer only is on the drive before it counts.
    pub async fn put(&self, calendar: &str, href: &str, new: Option<Object>) -> Result<()> {
        let kept = match self.state().get(calendar) {
            Some(found) if found.is_local() => Some(found.contents.with(href, new.as_ref())?),
            _ => None,
        };
        if let Some(bytes) = kept {
            let path = self.paths.kept(calendar);
            blocking(move || files::write_through(&path, &bytes)).await?;
        }
        self.replace(calendar, |object| object.href == href, new);
        Ok(())
    }

    /// Puts `new` in place of everything there is of an event in Outlook.
    pub fn put_occurrences(&self, calendar: &str, event: &str, new: Vec<Object>) {
        let of_it = |object: &Object| {
            object.href == event
                || matches!(&object.data, Data::Instance(own) if own.series.as_deref() == Some(event))
        };
        self.replace(calendar, of_it, new);
    }

    fn replace(
        &self,
        calendar: &str,
        old: impl Fn(&Object) -> bool,
        new: impl IntoIterator<Item = Object>,
    ) {
        let mut state = self.state();
        let Some(calendar) = state.get_mut(calendar) else {
            return;
        };
        calendar.contents.objects.retain(|object| !old(object));
        calendar.contents.objects.extend(new);
        calendar.contents.tag = None;
        calendar.changes += 1;
        if !calendar.is_local() {
            self.save_contents(calendar);
        }
        drop(state);
        self.changed();
    }

    /// Has the desktop told that something changed.
    pub fn changed(&self) {
        self.unannounced.notify_one();
    }

    /// Waits until there's a change the desktop hasn't been told.
    pub async fn announced(&self) {
        self.unannounced.notified().await;
    }
}
