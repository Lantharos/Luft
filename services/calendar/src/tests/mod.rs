mod caldav;
mod local;
mod moving;
mod outlook;
mod servers;

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use anyhow::Result;
use luft_calendar::types::{Event, EventDraft, Repeat, Scope};
use tempfile::TempDir;

use crate::bus::Error;
use crate::hub::Hub;
use crate::paths::Paths;
use crate::sources::Reach;
use crate::sources::graph::Graph;
use crate::sources::http::Auth;
use crate::writes::{self, Ask};
use crate::{ics::time, sync};
use servers::{Caldav, Outlook};

const ONE_MINUTE: i64 = 60_000;

/// A desktop's calendars, in a home folder of its own.
struct Desk {
    hub: Arc<Hub>,
    home: TempDir,
}

fn hub(home: &TempDir, accounts: HashMap<String, Reach>) -> Arc<Hub> {
    let paths = Paths {
        settings: home.path().join("settings.json"),
        local: home.path().join("local"),
        cache: home.path().join("cache"),
    };
    let reaching = move |account: String| -> futures_util::future::BoxFuture<'static, _> {
        let reach = accounts[&account].clone();
        Box::pin(async move { Ok(reach) })
    };
    Arc::new(Hub::new(paths, Box::new(reaching)).unwrap())
}

impl From<&Caldav> for Reach {
    fn from(server: &Caldav) -> Self {
        Reach::Caldav {
            server: server.address.clone(),
            auth: Auth::Bearer {
                token: "test".to_owned(),
            },
        }
    }
}

impl From<&Outlook> for Reach {
    fn from(server: &Outlook) -> Self {
        Reach::Graph(Graph::new(server.address.clone(), "test".to_owned()))
    }
}

impl Desk {
    /// Starts with each account's calendars up to date.
    async fn with(accounts: &[(&str, Reach)]) -> Self {
        let home = tempfile::tempdir().unwrap();
        let known = accounts
            .iter()
            .map(|(name, reach)| ((*name).to_owned(), reach.clone()))
            .collect();
        let desk = Self {
            hub: hub(&home, known),
            home,
        };
        for (account, _) in accounts {
            sync::sync_account(&desk.hub, account).await.unwrap();
        }
        desk
    }

    /// The same calendars after the service started again.
    fn restarted(&self) -> Self {
        Self {
            hub: hub(&self.home, HashMap::new()),
            home: tempfile::tempdir().unwrap(),
        }
    }

    fn calendar(&self, title: &str) -> String {
        let state = self.hub.state();
        let found = state
            .calendars
            .iter()
            .find(|calendar| calendar.known.title == title);
        found.unwrap().id().to_owned()
    }

    fn events(&self) -> Vec<Event> {
        self.hub.state().events(0, i64::from(i32::MAX) * 1000)
    }

    fn event(&self, start: i64) -> Event {
        let found = self.events().into_iter().find(|event| event.start == start);
        found.unwrap()
    }

    /// Saves the event dialog opened on `event` after `edit`.
    async fn save(
        &self,
        event: &Event,
        scope: Scope,
        edit: impl FnOnce(&mut EventDraft),
    ) -> Result<Event> {
        let mut new = EventDraft {
            calendar_id: event.calendar_id.clone(),
            title: event.title.clone(),
            start: event.start,
            end: event.end,
            all_day: event.all_day,
            location: event.location.clone(),
            repeat: event.repeat,
            reminder: event.reminder,
        };
        edit(&mut new);
        let ask = Ask::new(&event.id, &event.version, scope)?;
        let id = writes::update(&self.hub, &ask, new).await?;
        let found = self.events().into_iter().find(|event| event.id == id);
        Ok(found.expect("the id leads to the changed event"))
    }

    async fn delete(&self, event: &Event, scope: Scope) -> Result<()> {
        let ask = Ask::new(&event.id, &event.version, scope)?;
        writes::delete(&self.hub, &ask).await
    }

    /// Waits until what was written has been read back from its server.
    async fn settled(&self) {
        let unread = || {
            self.hub.state().calendars.iter().any(|calendar| {
                calendar.account().is_some()
                    && calendar
                        .contents
                        .objects
                        .iter()
                        .any(|object| object.etag.is_none())
            })
        };
        while unread() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    }
}

fn at(wall: &str) -> i64 {
    let clock = time::Clock::Known(time::zone("Europe/Zagreb"));
    let read = time::read(wall, &clock).unwrap();
    read.at.timestamp_millis()
}

fn new_event(calendar: &str, title: &str, start: i64) -> EventDraft {
    EventDraft {
        calendar_id: calendar.to_owned(),
        title: title.to_owned(),
        start,
        end: start + 30 * ONE_MINUTE,
        all_day: false,
        location: None,
        repeat: Repeat::Never,
        reminder: None,
    }
}

fn refusal<T: std::fmt::Debug>(done: Result<T>) -> Error {
    done.unwrap_err().downcast().unwrap()
}
