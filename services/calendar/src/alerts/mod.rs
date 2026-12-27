mod timer;

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use anyhow::Result;
use chrono::Utc;
use luft_calendar::types::{Alert, Event};
use serde::{Deserialize, Serialize};
use tokio::sync::Notify;

use crate::hub::Hub;
use crate::model::ids;
use crate::store::files;
use timer::Timer;

const MINUTE: i64 = 60_000;
const DAY: i64 = 24 * 60 * MINUTE;
/// How late an alert still counts as on time.
const ON_TIME: i64 = 5 * MINUTE;
/// How long after its time a reminder missed while the computer was off is still shown.
const REMINDERS_KEPT: i64 = 7 * DAY;

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Snoozed {
    id: String,
    /// When its event starts: once that moves, its own alerts count again.
    start: i64,
    until: i64,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct Kept {
    /// Every alert up to here has rung.
    checked: Option<i64>,
    waiting: Vec<Alert>,
    snoozed: Vec<Snoozed>,
}

/// Which alerts have rung, also while the computer was off, and what the
/// desktop still has to show of them.
pub struct Alerts {
    kept: Mutex<Kept>,
    path: PathBuf,
    again: Notify,
    unannounced: Notify,
}

fn alert(event: Event) -> Alert {
    Alert {
        id: event.id,
        title: event.title,
        start: event.start,
        end: event.end,
        all_day: event.all_day,
        location: event.location,
        join_url: event.join_url,
    }
}

/// Whether an alert for `at` is still worth showing: it's on time, or its event isn't
/// over. A reminder has nothing to be over, so it's shown days later too.
fn matters(event: &Event, at: i64, now: i64) -> bool {
    let kept = if event.start == event.end {
        event.end + REMINDERS_KEPT
    } else {
        event.end
    };
    now - at <= ON_TIME || now < kept
}

impl Kept {
    /// Puts `alert` in line, in place of one for the same event or series.
    fn wait(&mut self, alert: Alert) {
        let series =
            |id: &str| ids::parse_event(id).map(|id| (id.calendar.to_owned(), id.uid.to_owned()));
        let own = series(&alert.id);
        self.waiting.retain(|waiting| series(&waiting.id) != own);
        self.waiting.push(alert);
    }
}

impl Alerts {
    /// What's left from the last time, or a start at `now`.
    pub fn load(path: &Path, now: i64) -> Result<Self> {
        let mut kept: Kept = files::recover(path)?;
        kept.checked.get_or_insert(now);
        let unannounced = Notify::new();
        if !kept.waiting.is_empty() {
            unannounced.notify_one();
        }
        Ok(Self {
            kept: Mutex::new(kept),
            path: path.to_owned(),
            again: Notify::new(),
            unannounced,
        })
    }

    fn kept(&self) -> MutexGuard<'_, Kept> {
        self.kept.lock().expect("alerts are never poisoned")
    }

    fn save(&self, kept: &Kept) {
        if let Err(error) = files::write(&self.path, kept) {
            eprintln!("Couldn't save which alerts have rung: {error:#}");
        }
    }

    pub fn waiting(&self) -> Vec<Alert> {
        self.kept().waiting.clone()
    }

    pub fn shown(&self, id: &str) {
        let mut kept = self.kept();
        kept.waiting.retain(|alert| alert.id != id);
        self.save(&kept);
    }

    /// Has the next alert found again.
    pub fn look_again(&self) {
        self.again.notify_one();
    }

    /// Waits until there are alerts the desktop hasn't been told of.
    pub async fn rang(&self) {
        self.unannounced.notified().await;
    }
}

impl Hub {
    /// Rings everything due by `now` and returns when to look again.
    pub fn ring(&self, now: i64) -> i64 {
        let mut kept = self.alerts.kept();
        let from = kept.checked.unwrap_or(now).min(now);
        let state = self.state();
        let mut next = now + DAY;
        let mut due = Vec::new();
        for event in state.alerting(from, next) {
            for &at in &event.alerts {
                if at > now {
                    next = next.min(at);
                } else if at > from && matters(&event, at, now) {
                    due.push((at, alert(event.clone())));
                }
            }
        }
        for snoozed in kept.snoozed.extract_if(.., |snoozed| snoozed.until <= now) {
            let event = state.event(&snoozed.id);
            if let Some(event) = event.filter(|event| event.start == snoozed.start) {
                due.push((snoozed.until, alert(event)));
            }
        }
        drop(state);
        for snoozed in &kept.snoozed {
            next = next.min(snoozed.until);
        }
        due.sort_by_key(|(at, alert)| (*at, alert.start));
        let rang = !due.is_empty();
        for (_, alert) in due {
            kept.wait(alert);
        }
        kept.checked = Some(now);
        self.alerts.save(&kept);
        if rang {
            self.alerts.unannounced.notify_one();
        }
        next
    }

    pub fn snooze(&self, id: &str, minutes: u32, now: i64) {
        let mut kept = self.alerts.kept();
        let Some(event) = self.state().event(id) else {
            return;
        };
        kept.snoozed.retain(|snoozed| snoozed.id != id);
        kept.snoozed.push(Snoozed {
            id: event.id,
            start: event.start,
            until: now + i64::from(minutes) * MINUTE,
        });
        self.alerts.save(&kept);
        self.alerts.look_again();
    }
}

/// Rings alerts when they're due, also after sleep and when the clock is set.
pub async fn run(hub: Arc<Hub>) {
    let timer = match Timer::new() {
        Ok(timer) => timer,
        Err(error) => return eprintln!("Alerts can't ring: {error}"),
    };
    loop {
        let next = hub.ring(Utc::now().timestamp_millis());
        tokio::select! {
            waited = timer.until(next) => {
                if let Err(error) = waited {
                    return eprintln!("Alerts stopped ringing: {error}");
                }
            }
            () = hub.alerts.again.notified() => {}
        }
    }
}
