use std::collections::HashMap;

use chrono::{DateTime, Days, Duration, NaiveDate, Utc};
use luft_calendar::types::Repeat;
use rrule::{RRule, RRuleSet, Tz, Unvalidated};

use super::alarm::{alerts, reminder};
use super::component::Component;
use super::join::join_url;
use super::rule::Rule;
use super::time::{self, Clock, Frame, When, local_date};

const MOST_OCCURRENCES: u16 = 5000;

/// One occurrence of an event in a calendar file.
#[derive(Clone, Debug, PartialEq)]
pub struct Occurrence {
    pub uid: String,
    /// When the event's rule puts it, which stays the same when it's moved on
    /// its own; none for an event that doesn't repeat.
    pub slot: Option<DateTime<Tz>>,
    pub start: DateTime<Tz>,
    pub end: DateTime<Tz>,
    pub all_day: bool,
    pub title: String,
    pub location: Option<String>,
    pub join_url: Option<String>,
    /// When to remind people, as instants.
    pub alerts: Vec<DateTime<Tz>>,
    pub repeat: Repeat,
    pub reminder: Option<i32>,
}

pub struct Span {
    pub start: When,
    pub length: Length,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Length {
    Days(u64),
    Time(Duration),
}

impl Length {
    pub fn between(start: DateTime<Tz>, end: DateTime<Tz>, all_day: bool) -> Self {
        if all_day {
            let days = (local_date(end) - local_date(start)).num_days();
            Length::Days(days.max(1) as u64)
        } else {
            Length::Time((end - start).max(Duration::zero()))
        }
    }

    pub fn end(self, start: DateTime<Tz>) -> DateTime<Tz> {
        match self {
            Length::Days(days) => time::midnight(local_date(start) + Days::new(days)),
            Length::Time(duration) => start + duration,
        }
    }
}

pub fn span(event: &Component) -> Option<Span> {
    let start = time::of(event.get("DTSTART")?)?;
    let end = event.get("DTEND").and_then(time::of);
    let duration = event
        .get("DURATION")
        .and_then(|duration| time::duration(&duration.value));
    let length = match (end, duration) {
        (Some(end), _) => Length::between(start.at, end.at, start.all_day),
        (None, Some(duration)) if start.all_day => Length::Days(duration.num_days().max(1) as u64),
        (None, Some(duration)) => Length::Time(duration.max(Duration::zero())),
        (None, None) if start.all_day => Length::Days(1),
        (None, None) => Length::Time(Duration::zero()),
    };
    Some(Span { start, length })
}

fn cancelled(event: &Component) -> bool {
    event
        .get("STATUS")
        .is_some_and(|status| status.value.eq_ignore_ascii_case("CANCELLED"))
}

fn overlaps(start: DateTime<Tz>, end: DateTime<Tz>, from: DateTime<Tz>, to: DateTime<Tz>) -> bool {
    start < to && (end > from || (end == start && start >= from))
}

fn occurrence(
    uid: &str,
    event: &Component,
    slot: Option<DateTime<Tz>>,
    span: &Span,
    start: DateTime<Tz>,
    repeat: Repeat,
) -> Occurrence {
    let end = span.length.end(start);
    Occurrence {
        uid: uid.to_owned(),
        slot,
        start,
        end,
        all_day: span.start.all_day,
        title: event.text("SUMMARY").unwrap_or_default(),
        location: event.text("LOCATION"),
        join_url: join_url(event),
        alerts: alerts(event, start, end),
        repeat,
        reminder: reminder(event),
    }
}

/// How an event repeats, as far as the event dialog can say it.
pub fn repeat_of(master: &Component, first: NaiveDate) -> Repeat {
    let mut rules = master.all("RRULE");
    match (rules.next(), rules.next(), master.get("RDATE")) {
        (None, _, None) => Repeat::Never,
        (Some(rule), None, None) => Rule::parse(&rule.value).repeat(first),
        _ => Repeat::Custom,
    }
}

/// `UNTIL` in UTC, as the recurrence library wants it whatever zone `DTSTART` has.
pub fn rule_in_utc(rule: &str, start: &When, clock: &Clock) -> String {
    rule.split(';')
        .map(|part| match part.split_once('=') {
            Some((key, value)) if key.eq_ignore_ascii_case("UNTIL") => {
                let until = time::read(value, clock).map(|until| {
                    if until.all_day || start.all_day {
                        time::midnight(
                            until.at.with_timezone(&Tz::LOCAL).date_naive() + Days::new(1),
                        ) - Duration::seconds(1)
                    } else {
                        clock.counted(until.at)
                    }
                });
                match until {
                    Some(until) => format!(
                        "UNTIL={}",
                        until.with_timezone(&Utc).format("%Y%m%dT%H%M%SZ")
                    ),
                    None => String::new(),
                }
            }
            _ => part.to_owned(),
        })
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join(";")
}

/// The times an event's repeat rules give as `clock` counts them, without its
/// exceptions, or none when one of them can't be read.
pub fn rule_set(master: &Component, start: &When, clock: &Clock) -> Option<RRuleSet> {
    let first = clock.counted(start.at);
    let mut set = RRuleSet::new(first);
    for rule in master.all("RRULE") {
        let parsed = rule_in_utc(&rule.value, start, clock)
            .parse::<RRule<Unvalidated>>()
            .ok()?;
        set = set.rrule(parsed.validate(first).ok()?);
    }
    Some(set)
}

fn recurrences(
    master: &Component,
    span: &Span,
    from: DateTime<Tz>,
    to: DateTime<Tz>,
) -> Option<Vec<DateTime<Tz>>> {
    let extra: Vec<_> = master.all("RDATE").flat_map(time::list).collect();
    if master.get("RRULE").is_none() && extra.is_empty() {
        return None;
    }
    let clock = master
        .get("DTSTART")
        .map_or(Frame::Floating, Frame::of)
        .clock();
    let mut set = rule_set(master, &span.start, &clock)?;
    if !extra.is_empty() {
        set = set.rdate(clock.counted(span.start.at));
    }
    for date in extra {
        set = set.rdate(clock.counted(date));
    }
    for date in master.all("EXDATE").flat_map(time::list) {
        set = set.exdate(clock.counted(date));
    }
    let longest = span.length.end(span.start.at) - span.start.at;
    Some(
        set.after(clock.counted(from - longest - Duration::days(1)))
            .before(clock.counted(to))
            .all(MOST_OCCURRENCES)
            .dates
            .into_iter()
            .map(|counted| clock.instant(counted))
            .collect(),
    )
}

/// Every occurrence in a calendar file that overlaps `from` to `to`.
pub fn occurrences(calendar: &Component, from: DateTime<Tz>, to: DateTime<Tz>) -> Vec<Occurrence> {
    let mut by_uid: HashMap<&str, (Option<&Component>, Vec<&Component>)> = HashMap::new();
    for event in calendar.events() {
        let uid = event.get("UID").map_or("", |uid| uid.value.as_str());
        let entry = by_uid.entry(uid).or_default();
        if event.get("RECURRENCE-ID").is_some() {
            entry.1.push(event);
        } else {
            entry.0 = Some(event);
        }
    }
    let mut found = Vec::new();
    for (uid, (master, moved)) in by_uid {
        let replaced: Vec<DateTime<Tz>> = moved.iter().filter_map(|event| slot_of(event)).collect();
        let mut repeat = Repeat::Never;
        if let Some((master, span)) = master.and_then(|master| Some((master, span(master)?))) {
            repeat = repeat_of(master, first_date(master, &span));
            let slots = recurrences(master, &span, from, to);
            let repeats = slots.is_some();
            for start in slots
                .unwrap_or_else(|| vec![span.start.at])
                .into_iter()
                .filter(|start| !cancelled(master) && !replaced.contains(start))
            {
                if overlaps(start, span.length.end(start), from, to) {
                    let slot = repeats.then_some(start);
                    found.push(occurrence(uid, master, slot, &span, start, repeat));
                }
            }
        }
        for event in moved.into_iter().filter(|event| !cancelled(event)) {
            let Some(own) = span(event) else { continue };
            let start = own.start.at;
            if overlaps(start, own.length.end(start), from, to) {
                found.push(occurrence(uid, event, slot_of(event), &own, start, repeat));
            }
        }
    }
    found.sort_by_key(|occurrence| (occurrence.start, occurrence.end));
    found
}

/// The day a series starts on by its own clock, which its rule counts from.
fn first_date(master: &Component, span: &Span) -> NaiveDate {
    let frame = master.get("DTSTART").map_or(Frame::Floating, Frame::of);
    frame.wall(span.start.at).date()
}

/// The occurrence of a repeating event a changed one stands in for.
pub fn slot_of(event: &Component) -> Option<DateTime<Tz>> {
    event
        .get("RECURRENCE-ID")
        .and_then(time::of)
        .map(|when| when.at)
}

/// The occurrence of event `uid` in its rule's `slot`, or the event itself when
/// it has none, unless it's gone.
pub fn occurrence_at(
    calendar: &Component,
    uid: &str,
    slot: Option<DateTime<Tz>>,
) -> Option<Occurrence> {
    let own = |event: &&Component| event.get("UID").is_some_and(|found| found.value == uid);
    let master = calendar
        .events()
        .filter(own)
        .find(|event| event.get("RECURRENCE-ID").is_none());
    let whole = master.and_then(|master| Some((master, span(master)?)));
    let repeat = whole.as_ref().map_or(Repeat::Never, |(master, span)| {
        repeat_of(master, first_date(master, span))
    });
    let changed = calendar
        .events()
        .filter(own)
        .find(|event| slot.is_some() && slot_of(event) == slot);
    if let Some(event) = changed {
        let span = span(event)?;
        return (!cancelled(event))
            .then(|| occurrence(uid, event, slot, &span, span.start.at, repeat));
    }
    let (master, span) = whole.filter(|(master, _)| !cancelled(master))?;
    let start = match (slot, recurrences_at(master, &span, slot)) {
        (None, None) => span.start.at,
        (Some(slot), Some(true)) => slot,
        _ => return None,
    };
    Some(occurrence(uid, master, slot, &span, start, repeat))
}

/// Whether an event's rule has `slot`, or none when the event doesn't repeat.
fn recurrences_at(master: &Component, span: &Span, slot: Option<DateTime<Tz>>) -> Option<bool> {
    let slot = slot.unwrap_or(span.start.at);
    recurrences(master, span, slot, slot + Duration::seconds(1))
        .map(|starts| starts.contains(&slot))
}
