use std::collections::HashMap;

use luft_calendar::types::{self, Event, Problem, Source};
use serde::{Deserialize, Serialize};

use super::{events, ids};
use crate::ics::{self, time};
use crate::store::{Choice, Object, Objects, Settings};

const PALETTE: [&str; 8] = [
    "#4f7cff", "#e5484d", "#30a46c", "#f5a524", "#8e4ec6", "#12a594", "#e93d82", "#978365",
];

/// Where a calendar's events come from.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Origin {
    Local,
    /// `remote` is the CalDAV collection's address.
    Account {
        account: String,
        remote: String,
    },
    Subscription {
        url: String,
    },
}

/// A calendar as its service describes it, kept so calendars show before the
/// service answers.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Known {
    pub id: String,
    pub origin: Origin,
    pub title: String,
    pub color: Option<String>,
    pub writable: bool,
    /// What its events call the person it belongs to, in lower case, such as
    /// `mailto:ada@example.com`.
    pub addresses: Vec<String>,
}

pub struct Calendar {
    pub known: Known,
    pub problem: Option<Problem>,
    pub contents: Objects,
    /// How often its events were changed here, so a sync that began before a
    /// change can tell and doesn't undo it.
    pub changes: u64,
}

impl Calendar {
    pub fn new(known: Known, contents: Objects) -> Self {
        Self {
            known,
            problem: None,
            contents,
            changes: 0,
        }
    }

    pub fn id(&self) -> &str {
        &self.known.id
    }

    pub fn is_local(&self) -> bool {
        self.known.origin == Origin::Local
    }

    pub fn account(&self) -> Option<&str> {
        match &self.known.origin {
            Origin::Account { account, .. } => Some(account),
            _ => None,
        }
    }

    /// Sets or clears what stands in its way, and says whether that's news.
    pub fn set_problem(&mut self, problem: Option<Problem>) -> bool {
        let news = self.problem != problem;
        self.problem = problem;
        news
    }

    /// Takes what it holds now where it comes from, and says whether its events differ.
    pub fn refresh(&mut self, fresh: Objects) -> bool {
        let news = !fresh.same_events(&self.contents);
        self.contents = fresh;
        news
    }

    /// The object that holds the event its calendar knows by `uid`.
    pub fn holding(&self, uid: &str) -> Option<&Object> {
        self.contents
            .objects
            .iter()
            .find(|object| object.uid() == Some(uid) || object.href == uid)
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
            problem: calendar.problem,
        }
    }

    pub fn infos(&self) -> Vec<types::Calendar> {
        self.calendars
            .iter()
            .map(|calendar| self.info(calendar))
            .collect()
    }

    fn shown_files(&self) -> impl Iterator<Item = (&Known, &ics::Component)> {
        self.calendars
            .iter()
            .filter(|calendar| self.shown(calendar.id()))
            .flat_map(|calendar| {
                let files = calendar.contents.objects.iter();
                files.filter_map(|object| Some((&calendar.known, object.parsed.as_ref()?)))
            })
    }

    /// The occurrences of shown calendars' events whose alerts can be between `from` and `to`.
    pub fn alerting(&self, from: i64, to: i64) -> Vec<Event> {
        self.shown_files()
            .filter_map(|(known, file)| Some((known, file, ics::reach(file)?)))
            .flat_map(|(known, file, reach)| {
                let start = time::instant(from) - reach - chrono::Duration::seconds(1);
                let end = time::instant(to) + reach + chrono::Duration::seconds(1);
                ics::occurrences(file, start, end)
                    .into_iter()
                    .map(|occurrence| events::from_file(known, file, occurrence))
            })
            .collect()
    }

    /// The event `id` is of, unless it's gone or its calendar is hidden.
    pub fn event(&self, id: &str) -> Option<Event> {
        let asked = ids::parse_event(id)?;
        let calendar = self
            .get(asked.calendar)
            .filter(|calendar| self.shown(calendar.id()))?;
        let file = calendar.holding(asked.uid)?.parsed.as_ref()?;
        let slot = asked.slot.map(time::instant);
        let occurrence = ics::occurrence_at(file, asked.uid, slot)?;
        Some(events::from_file(&calendar.known, file, occurrence))
    }

    /// The occurrences of shown calendars' events that overlap `from` to `to`.
    pub fn events(&self, from: i64, to: i64) -> Vec<Event> {
        let (start, end) = (time::instant(from), time::instant(to));
        let mut events: Vec<Event> = self
            .shown_files()
            .flat_map(|(known, file)| {
                ics::occurrences(file, start, end)
                    .into_iter()
                    .map(|occurrence| events::from_file(known, file, occurrence))
            })
            .collect();
        events.sort_by_key(|event| (event.start, event.end));
        events
    }
}
