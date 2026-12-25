use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};

use chrono::{DateTime, Datelike, Days, Duration, NaiveDate, NaiveDateTime};
use rrule::{RRule, RRuleSet, Tz, Unvalidated};

use super::super::component::Component;
use super::super::rule::Rule;
use super::{WALL, name};

const FIRST_YEAR: i32 = 1970;
const LAST_YEAR: i32 = 2100;
/// A zone has two changes a year, or a few more where they were often decided anew.
const MOST_CHANGES: u16 = 2000;

/// When clocks in a zone are set to another offset from UTC, in seconds.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Change {
    at: NaiveDateTime,
    from: i32,
    to: i32,
}

/// A zone that only the file with its `VTIMEZONE` knows.
#[derive(Debug, PartialEq, Eq)]
pub struct OwnZone {
    /// In the order they come, never empty.
    changes: Vec<Change>,
}

fn offset(text: &str) -> Option<i32> {
    let text = text.trim();
    let (sign, digits) = match text.strip_prefix('-') {
        Some(rest) => (-1, rest),
        None => (1, text.strip_prefix('+').unwrap_or(text)),
    };
    let part = |at: usize| digits.get(at..at + 2)?.parse::<i32>().ok();
    let seconds = if digits.len() > 4 { part(4)? } else { 0 };
    Some(sign * (part(0)? * 3600 + part(2)? * 60 + seconds))
}

fn wall(text: &str) -> Option<NaiveDateTime> {
    NaiveDateTime::parse_from_str(text.trim(), WALL).ok()
}

/// The end of a rule by the clock that's on the wall before each change.
fn until(text: &str, from: i32) -> Option<NaiveDateTime> {
    let text = text.trim();
    match text.strip_suffix(['Z', 'z']) {
        Some(utc) => Some(wall(utc)? + Duration::seconds(from.into())),
        None => wall(text).or_else(|| {
            let day = NaiveDate::parse_from_str(text, "%Y%m%d").ok()?;
            day.and_hms_opt(23, 59, 59)
        }),
    }
}

/// Every time a rule comes from 1970 on. Files often start one in 1601, and
/// counting from there takes long.
fn by_rule(rule: &Rule, start: NaiveDateTime, from: i32) -> Option<Vec<NaiveDateTime>> {
    let mut rule = rule.clone();
    if let Some(end) = rule.get("UNTIL") {
        let end = until(end, from)?;
        rule.set("UNTIL", format!("{}Z", end.format(WALL)));
    }
    let every_year = rule.get("FREQ") == Some("YEARLY") && rule.interval() == 1;
    let start = Some(start)
        .filter(|start| every_year && rule.get("COUNT").is_none() && start.year() < FIRST_YEAR)
        .and_then(|start| start.with_year(FIRST_YEAR))
        .unwrap_or(start);
    let start = start.and_utc().with_timezone(&Tz::UTC);
    let last = NaiveDate::from_ymd_opt(LAST_YEAR, 1, 1)?.and_hms_opt(0, 0, 0)?;
    let rule = rule.text().parse::<RRule<Unvalidated>>().ok()?;
    let set = RRuleSet::new(start).rrule(rule.validate(start).ok()?);
    Some(
        set.before(last.and_utc().with_timezone(&Tz::UTC))
            .all(MOST_CHANGES)
            .dates
            .iter()
            .map(DateTime::naive_utc)
            .collect(),
    )
}

/// The changes a `STANDARD` or `DAYLIGHT` part of a definition says.
fn observed(part: &Component) -> Option<Vec<Change>> {
    let from = offset(&part.get("TZOFFSETFROM")?.value)?;
    let to = offset(&part.get("TZOFFSETTO")?.value)?;
    let start = wall(&part.get("DTSTART")?.value)?;
    let mut walls = vec![start];
    for rule in part.all("RRULE") {
        walls.extend(by_rule(&Rule::parse(&rule.value), start, from)?);
    }
    let before = Duration::seconds(from.into());
    let mut instants: Vec<NaiveDateTime> = walls.into_iter().map(|wall| wall - before).collect();
    for date in part.all("RDATE").flat_map(|dates| dates.value.split(',')) {
        instants.push(match date.trim().strip_suffix(['Z', 'z']) {
            Some(utc) => wall(utc)?,
            None => wall(date)? - before,
        });
    }
    Some(
        instants
            .into_iter()
            .map(|at| Change { at, from, to })
            .collect(),
    )
}

impl OwnZone {
    /// Reads a `VTIMEZONE`, or gives none when a part of it makes no sense.
    fn read(definition: &Component) -> Option<Self> {
        let mut changes = Vec::new();
        for part in definition
            .children
            .iter()
            .filter(|part| matches!(part.name.as_str(), "STANDARD" | "DAYLIGHT"))
        {
            changes.extend(observed(part)?);
        }
        changes.sort_by_key(|change| change.at);
        changes.dedup();
        (!changes.is_empty()).then_some(Self { changes })
    }

    fn offset_at(&self, at: NaiveDateTime) -> Duration {
        let passed = self.changes.partition_point(|change| change.at <= at);
        let seconds = match passed.checked_sub(1) {
            Some(last) => self.changes[last].to,
            None => self.changes[0].from,
        };
        Duration::seconds(seconds.into())
    }

    pub fn wall(&self, at: DateTime<Tz>) -> NaiveDateTime {
        at.naive_utc() + self.offset_at(at.naive_utc())
    }

    /// The instant clocks show `wall`, the first of two when they're set back
    /// over it. A time they skip counts on from before the change.
    pub fn at(&self, wall: NaiveDateTime) -> DateTime<Tz> {
        let [before, after] =
            [wall - Days::new(1), wall + Days::new(1)].map(|near| self.offset_at(near));
        let at = [before, after]
            .into_iter()
            .find(|offset| self.offset_at(wall - *offset) == *offset)
            .unwrap_or(before);
        (wall - at).and_utc().with_timezone(&Tz::UTC)
    }
}

/// The zones a file defines that aren't known by their name. Calendars repeat
/// the same definition in every file, so each is worked out once.
pub fn own_zones(calendar: &Component) -> HashMap<String, Arc<OwnZone>> {
    static READ: LazyLock<Mutex<HashMap<String, Option<Arc<OwnZone>>>>> =
        LazyLock::new(Mutex::default);
    calendar
        .children
        .iter()
        .filter(|child| child.name == "VTIMEZONE")
        .filter_map(|definition| {
            let tzid = &definition.get("TZID")?.value;
            if name(tzid).is_some() {
                return None;
            }
            let zone = READ
                .lock()
                .expect("definitions are never poisoned")
                .entry(definition.written())
                .or_insert_with(|| OwnZone::read(definition).map(Arc::new))
                .clone()?;
            Some((tzid.clone(), zone))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use chrono::{NaiveDateTime, TimeZone, Utc};
    use rrule::Tz;

    use super::{Component, OwnZone, WALL};
    use crate::ics::time::{definition, zone};

    fn read(definition: &str) -> OwnZone {
        OwnZone::read(&Component::parse_all(definition)[0]).unwrap()
    }

    fn utc(zone: &OwnZone, wall: &str) -> String {
        let wall = NaiveDateTime::parse_from_str(wall, WALL).unwrap();
        zone.at(wall).format(WALL).to_string()
    }

    #[test]
    fn definitions_agree_with_the_zones_they_define() {
        for name in [
            "Europe/Tirane",
            "America/New_York",
            "Australia/Lord_Howe",
            "Asia/Jerusalem",
            "America/Nuuk",
            "Asia/Kolkata",
        ] {
            let own = OwnZone::read(&definition(name).unwrap()).unwrap();
            let start = Utc.with_ymd_and_hms(2026, 1, 1, 0, 0, 0).unwrap();
            for half_hours in 0..2 * 24 * 800 {
                let at =
                    (start + chrono::Duration::minutes(30 * half_hours)).with_timezone(&Tz::UTC);
                let wall = at.with_timezone(&zone(name)).naive_local();
                assert_eq!(own.wall(at), wall, "{name} at {at}");
                let first = zone(name).from_local_datetime(&wall).earliest().unwrap();
                assert_eq!(own.at(wall), first, "{name} at {wall}");
            }
        }
    }

    #[test]
    fn rules_that_end_and_listed_dates_are_followed() {
        let zone = read(
            "BEGIN:VTIMEZONE\nTZID:Office\nBEGIN:STANDARD\nDTSTART:16010101T030000\nTZOFFSETFROM:+0200\nTZOFFSETTO:+0100\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU;UNTIL=20261025T010000Z\nEND:STANDARD\nBEGIN:DAYLIGHT\nDTSTART:16010101T020000\nTZOFFSETFROM:+0100\nTZOFFSETTO:+0200\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU;UNTIL=20260329T010000Z\nEND:DAYLIGHT\nBEGIN:DAYLIGHT\nDTSTART:20270601T000000\nTZOFFSETFROM:+0100\nTZOFFSETTO:+013015\nRDATE:20270601T000000,20280601T000000\nEND:DAYLIGHT\nEND:VTIMEZONE\n",
        );
        assert_eq!(utc(&zone, "20260701T120000"), "20260701T100000");
        assert_eq!(utc(&zone, "20261025T023000"), "20261025T003000");
        assert_eq!(utc(&zone, "20270501T120000"), "20270501T110000");
        assert_eq!(utc(&zone, "20270701T120000"), "20270701T102945");
        assert_eq!(utc(&zone, "20260329T023000"), "20260329T013000");
    }
}
