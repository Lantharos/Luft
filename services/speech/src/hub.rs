use std::sync::Mutex;
use std::time::Duration;

use anyhow::Result;
use luft_models::Library;
use luft_speech::types::Engine;
use tokio::sync::mpsc::UnboundedSender;
use tokio::sync::oneshot;
use zbus::names::UniqueName;

use crate::dictation::Session;
use crate::engines::Processor;
use crate::models::manifest::{self, CATALOG, Entry};
use crate::plan::Plan;
use crate::preferences;
use crate::warm::Warm;

pub const NAME: &str = "com.lantharos.Speech1";
pub const PATH: &str = "/com/lantharos/Speech1";
const WARM_FOR: Duration = Duration::from_secs(180);

pub enum Event {
    Partial(String),
    Typed(String),
    Sent(oneshot::Sender<()>),
    Level(f64),
    Quiet,
    Changed,
}

pub struct Hub {
    pub processor: Processor,
    pub models: Library<Engine>,
    pub warm: Warm,
    pub session: tokio::sync::Mutex<Option<Session>>,
    pub listener: Mutex<Option<UniqueName<'static>>>,
    pub events: UnboundedSender<Event>,
}

impl Hub {
    pub fn new(events: UnboundedSender<Event>) -> Result<Self> {
        let changes = events.clone();
        Ok(Self {
            processor: Processor::detect(),
            models: Library::open("luft-speech", &CATALOG, move || {
                let _ = changes.send(Event::Changed);
            })?,
            warm: Warm::default(),
            session: tokio::sync::Mutex::new(None),
            listener: Mutex::new(None),
            events,
        })
    }

    /// Downloads the model dictation needs. One the person removed while
    /// dictation was on only comes back once they `asked` for dictation to be
    /// set up differently, or turned it off in between.
    pub fn follow_settings(&self, asked: bool) {
        if !preferences::read().enabled {
            for entry in manifest::models() {
                if let Err(error) = self.models.store.want(entry) {
                    eprintln!("Couldn't note that {} may come back: {error:#}", entry.id);
                }
            }
            return;
        }
        let plan = Plan::now(None, self.processor);
        for entry in manifest::models() {
            if entry.id != plan.model.id {
                self.models.cancel_install(&entry.id);
            }
        }
        if self.processor.runs(plan.engine)
            && !self.models.store.installed(plan.model)
            && (asked || !self.models.store.declined(plan.model))
            && let Err(error) = self.models.install(plan.model)
        {
            eprintln!("Couldn't download {}: {error:#}", plan.model.id);
        }
    }

    pub fn remove(&self, entry: &'static Entry) -> Result<()> {
        self.models.remove(entry)?;
        if preferences::read().enabled {
            self.models.store.decline(entry)?;
        }
        Ok(())
    }

    pub fn busy(&self) -> bool {
        self.warm.expire(WARM_FOR);
        self.warm.busy()
            || self.models.downloads.active()
            || self
                .session
                .try_lock()
                .map_or(true, |session| session.is_some())
    }
}
