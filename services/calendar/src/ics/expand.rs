use std::collections::HashMap;

use chrono::{DateTime, Days, Duration, Utc};
use rrule::{RRule, RRuleSet, Tz, Unvalidated};

use super::component::Component;
use super::join::join_url;
use super::time::{self, When};

const MOST_OCCURRENCES: u16 = 5000;

/// One occurrence of an event in a calendar file.
#[derive(Clone, Debug, PartialEq)]
pub struct Occurrence {
    pub uid: String,
    pub start: DateTime<Tz>,
    pub end: DateTime<Tz>,
    pub all_day: bool,
    pub title: String,
    pub location: Option<String>,
    pub join_url: Option<String>,
    /// When to remind people, as instants.
    pub alerts: Vec<DateTime<Tz>>,
}

struct Span {
    start: When,
    length: Length,
}

#[derive(Clone, Copy)]
enum Length {
    Days(u64),
    Time(Duration),
}

impl Length {
    fn end(self, start: DateTime<Tz>) -> DateTime<Tz> {
        match self {
            Length::Days(days) => {
                time::midnight(start.with_timezone(&Tz::LOCAL).date_naive() + Days::new(days))
            }
            Length::Time(duration) => start + duration,
        }
    }
}

fn span(event: &Component) -> Option<Span> {
    let start = time::of(event.get("DTSTART")?)?;
    let end = event.get("DTEND").and_then(time::of);
    let length = match (
        end,
        event
            .get("DURATION")
            .and_then(|duration| time::duration(&duration.value)),
    ) {
        (Some(end), _) if start.all_day => Length::Days(day_count(start.at, end.at)),
        (Some(end), _) => Length::Time((end.at - start.at).max(Duration::zero())),
        (None, Some(duration)) if start.all_day => Length::Days(duration.num_days().max(1) as u64),
        (None, Some(duration)) => Length::Time(duration.max(Duration::zero())),
        (None, None) if start.all_day => Length::Days(1),
        (None, None) => Length::Time(Duration::zero()),
    };
    Some(Span { start, length })
}

fn day_count(start: DateTime<Tz>, end: DateTime<Tz>) -> u64 {
    let days = (end.with_timezone(&Tz::LOCAL).date_naive()
        - start.with_timezone(&Tz::LOCAL).date_naive())
    .num_days();
    days.max(1) as u64
}

fn cancelled(event: &Component) -> bool {
    event
        .get("STATUS")
        .is_some_and(|status| status.value.eq_ignore_ascii_case("CANCELLED"))
}

fn overlaps(start: DateTime<Tz>, end: DateTime<Tz>, from: DateTime<Tz>, to: DateTime<Tz>) -> bool {
    start < to && (end > from || (end == start && start >= from))
}

fn alerts(event: &Component, start: DateTime<Tz>, end: DateTime<Tz>) -> Vec<DateTime<Tz>> {
    event
        .children
        .iter()
        .filter(|child| child.name == "VALARM")
        .filter_map(|alarm| alarm.get("TRIGGER"))
        .filter_map(|trigger| {
            if trigger.param("VALUE") == Some("DATE-TIME") {
                return time::read(&trigger.value, None).map(|when| when.at);
            }
            let offset = time::duration(&trigger.value)?;
            let anchor = if trigger.param("RELATED") == Some("END") {
                end
            } else {
                start
            };
            Some(anchor + offset)
        })
        .collect()
}

fn occurrence(
    uid: &str,
    event: &Component,
    fallback: Option<&Component>,
    start: DateTime<Tz>,
    end: DateTime<Tz>,
    all_day: bool,
) -> Occurrence {
    let text = |name: &str| {
        event
            .text(name)
            .or_else(|| fallback.and_then(|master| master.text(name)))
    };
    let with_alarms = if event.children.iter().any(|child| child.name == "VALARM") {
        event
    } else {
        fallback.unwrap_or(event)
    };
    Occurrence {
        uid: uid.to_owned(),
        start,
        end,
        all_day,
        title: text("SUMMARY").unwrap_or_default(),
        location: text("LOCATION"),
        join_url: join_url(event).or_else(|| fallback.and_then(join_url)),
        alerts: alerts(with_alarms, start, end),
    }
}

/// `UNTIL` in UTC, as the recurrence library wants it whatever zone `DTSTART` has.
fn rule_in_utc(rule: &str, start: &When, zone: Option<&str>) -> String {
    rule.split(';')
        .map(|part| match part.split_once('=') {
            Some((key, value)) if key.eq_ignore_ascii_case("UNTIL") => {
                let until = time::read(value, zone).map(|until| {
                    if until.all_day || start.all_day {
                        time::midnight(
                            until.at.with_timezone(&Tz::LOCAL).date_naive() + Days::new(1),
                        ) - Duration::seconds(1)
                    } else {
                        until.at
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

fn recurrences(
    master: &Component,
    span: &Span,
    from: DateTime<Tz>,
    to: DateTime<Tz>,
) -> Option<Vec<DateTime<Tz>>> {
    let rules: Vec<_> = master.all("RRULE").collect();
    let extra: Vec<_> = master.all("RDATE").flat_map(time::list).collect();
    if rules.is_empty() && extra.is_empty() {
        return None;
    }
    let zone = master.get("DTSTART").and_then(|start| start.param("TZID"));
    let mut set = RRuleSet::new(span.start.at);
    for rule in rules {
        let parsed = rule_in_utc(&rule.value, &span.start, zone)
            .parse::<RRule<Unvalidated>>()
            .ok()?;
        set = set.rrule(parsed.validate(span.start.at).ok()?);
    }
    if !extra.is_empty() {
        set = set.rdate(span.start.at);
    }
    for date in extra {
        set = set.rdate(date);
    }
    for date in master.all("EXDATE").flat_map(time::list) {
        set = set.exdate(date);
    }
    let longest = span.length.end(span.start.at) - span.start.at;
    Some(
        set.after(from - longest - Duration::days(1))
            .before(to)
            .all(MOST_OCCURRENCES)
            .dates,
    )
}

/// Every occurrence in a calendar file that overlaps `from` to `to`.
pub fn occurrences(calendar: &Component, from: DateTime<Tz>, to: DateTime<Tz>) -> Vec<Occurrence> {
    let mut by_uid: HashMap<String, (Option<&Component>, Vec<&Component>)> = HashMap::new();
    for event in calendar.events() {
        let uid = event
            .get("UID")
            .map(|uid| uid.value.clone())
            .unwrap_or_default();
        let entry = by_uid.entry(uid).or_default();
        if event.get("RECURRENCE-ID").is_some() {
            entry.1.push(event);
        } else {
            entry.0 = Some(event);
        }
    }
    let mut found = Vec::new();
    for (uid, (master, moved)) in by_uid {
        let replaced: Vec<i64> = moved
            .iter()
            .filter_map(|event| event.get("RECURRENCE-ID").and_then(time::of))
            .map(|when| when.at.timestamp())
            .collect();
        if let Some(master) = master.filter(|master| !cancelled(master))
            && let Some(span) = span(master)
        {
            let starts =
                recurrences(master, &span, from, to).unwrap_or_else(|| vec![span.start.at]);
            for start in starts
                .into_iter()
                .filter(|start| !replaced.contains(&start.timestamp()))
            {
                let end = span.length.end(start);
                if overlaps(start, end, from, to) {
                    found.push(occurrence(
                        &uid,
                        master,
                        None,
                        start,
                        end,
                        span.start.all_day,
                    ));
                }
            }
        }
        for event in moved.into_iter().filter(|event| !cancelled(event)) {
            let Some(own) = span(event) else { continue };
            let end = own.length.end(own.start.at);
            if overlaps(own.start.at, end, from, to) {
                found.push(occurrence(
                    &uid,
                    event,
                    master,
                    own.start.at,
                    end,
                    own.start.all_day,
                ));
            }
        }
    }
    found.sort_by_key(|occurrence| (occurrence.start, occurrence.end));
    found
}
