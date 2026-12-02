use std::collections::HashMap;

use luft_calendar::types::{self, Event, Source};
use rrule::Tz;
use serde::{Deserialize, Serialize};

use super::ids;
use crate::ics::{self, time};
use crate::store::{Choice, Data, Objects, Settings};

const PALETTE: [&str; 8] = [
    "#4f7cff", "#e5484d", "#30a46c", "#f5a524", "#8e4ec6", "#12a594", "#e93d82", "#978365",
];

/// Where a calendar's events come from.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Origin {
    Local,
    /// `remote` is the CalDAV collection's address, or Microsoft's id for the
    /// calendar when `graph`.
    #[serde(rename_all = "camelCase")]
    Account {
        account: String,
        remote: String,
        graph: bool,
    },
    Subscription {
        url: String,
    },
}

/// A calendar as its service describes it, kept so calendars show before the
/// service answers.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Known {
    pub id: String,
    pub origin: Origin,
    pub title: String,
    pub color: Option<String>,
    pub writable: bool,
}

pub struct Calendar {
    pub known: Known,
    pub problem: Option<String>,
    pub contents: Objects,
}

impl Calendar {
    pub fn new(known: Known, contents: Objects) -> Self {
        Self {
            known,
            problem: None,
            contents,
        }
    }

    pub fn id(&self) -> &str {
        &self.known.id
    }

    pub fn account(&self) -> Option<&str> {
        match &self.known.origin {
            Origin::Account { account, .. } => Some(account),
            _ => None,
        }
    }
}

#[derive(Default)]
pub struct State {
    pub calendars: Vec<Calendar>,
    pub settings: Settings,
    pub account_names: HashMap<String, String>,
}

fn plain_color(color: &str) -> Option<String> {
    let hex = color.trim().strip_prefix('#')?;
    (hex.len() >= 6 && hex[..6].chars().all(|digit| digit.is_ascii_hexdigit()))
        .then(|| format!("#{}", hex[..6].to_ascii_lowercase()))
}

impl State {
    pub fn get(&self, id: &str) -> Option<&Calendar> {
        self.calendars.iter().find(|calendar| calendar.id() == id)
    }

    pub fn get_mut(&mut self, id: &str) -> Option<&mut Calendar> {
        self.calendars
            .iter_mut()
            .find(|calendar| calendar.id() == id)
    }

    fn choice(&self, id: &str) -> Option<&Choice> {
        self.settings.choices.get(id)
    }

    pub fn shown(&self, id: &str) -> bool {
        self.choice(id).is_none_or(|choice| !choice.hidden)
    }

    fn own_color(&self, calendar: &Calendar) -> Option<String> {
        self.choice(calendar.id())
            .and_then(|choice| choice.color.as_deref())
            .or(calendar.known.color.as_deref())
            .and_then(plain_color)
    }

    pub fn color(&self, calendar: &Calendar) -> String {
        self.own_color(calendar)
            .unwrap_or_else(|| PALETTE[0].to_owned())
    }

    /// Gives each calendar without a color of its own the palette's least
    /// used one, so calendars side by side tell apart. Says whether it gave
    /// any, which then need saving.
    pub fn claim_colors(&mut self) -> bool {
        let mut claimed = false;
        for index in 0..self.calendars.len() {
            if self.own_color(&self.calendars[index]).is_some() {
                continue;
            }
            let used: Vec<String> = self
                .calendars
                .iter()
                .filter_map(|calendar| self.own_color(calendar))
                .collect();
            let color = PALETTE
                .iter()
                .min_by_key(|color| used.iter().filter(|taken| taken == color).count())
                .expect("the palette has colors");
            let id = self.calendars[index].id().to_owned();
            self.settings.choices.entry(id).or_default().color = Some((*color).to_owned());
            claimed = true;
        }
        claimed
    }

    pub fn info(&self, calendar: &Calendar) -> types::Calendar {
        let source = match &calendar.known.origin {
            Origin::Local => Source::Local,
            Origin::Account { account, .. } => Source::Account {
                account: account.clone(),
                name: self.account_names.get(account).cloned().unwrap_or_default(),
            },
            Origin::Subscription { url } => Source::Subscription { url: url.clone() },
        };
        types::Calendar {
            id: calendar.id().to_owned(),
            title: self
                .choice(calendar.id())
                .and_then(|choice| choice.title.clone())
                .unwrap_or_else(|| calendar.known.title.clone()),
            color: self.color(calendar),
            shown: self.shown(calendar.id()),
            writable: calendar.known.writable,
            source,
            problem: calendar.problem.clone(),
        }
    }

    pub fn infos(&self) -> Vec<types::Calendar> {
        self.calendars
            .iter()
            .map(|calendar| self.info(calendar))
            .collect()
    }

    /// The occurrences of shown calendars' events that overlap `from` to `to`.
    pub fn events(&self, from: i64, to: i64) -> Vec<Event> {
        let (start, end) = (time::instant(from), time::instant(to));
        let mut events = Vec::new();
        for calendar in self
            .calendars
            .iter()
            .filter(|calendar| self.shown(calendar.id()))
        {
            for object in &calendar.contents.objects {
                match (&object.data, &object.parsed) {
                    (Data::Ics { .. }, Some(parsed)) => {
                        events.extend(
                            ics::occurrences(parsed, start, end)
                                .into_iter()
                                .map(|occurrence| occurrence_event(calendar.id(), occurrence)),
                        );
                    }
                    (Data::Instance(instance), _)
                        if instance.start < to
                            && (instance.end > from || instance.start >= from) =>
                    {
                        events.push(Event {
                            id: ids::event(calendar.id(), instance.start, &object.href),
                            calendar_id: calendar.id().to_owned(),
                            title: instance.title.clone(),
                            start: instance.start,
                            end: instance.end,
                            all_day: instance.all_day,
                            location: instance.location.clone(),
                            join_url: instance.join_url.clone(),
                            alerts: instance.alerts.clone(),
                        });
                    }
                    _ => {}
                }
            }
        }
        events.sort_by_key(|event| (event.start, event.end));
        events
    }
}

fn occurrence_event(calendar: &str, occurrence: ics::Occurrence) -> Event {
    let start = occurrence.start.timestamp_millis();
    Event {
        id: ids::event(calendar, start, &occurrence.uid),
        calendar_id: calendar.to_owned(),
        title: occurrence.title,
        start,
        end: occurrence.end.timestamp_millis(),
        all_day: occurrence.all_day,
        location: occurrence.location,
        join_url: occurrence.join_url,
        alerts: occurrence
            .alerts
            .iter()
            .map(|alert| alert.with_timezone(&Tz::UTC).timestamp_millis())
            .collect(),
    }
}
