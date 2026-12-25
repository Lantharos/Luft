mod definition;
mod frame;
mod own;
pub mod zones;

use std::str::FromStr;
use std::sync::Arc;

use chrono::{DateTime, Duration, NaiveDate, NaiveDateTime, TimeZone, Utc};
use rrule::Tz;

pub use definition::definition;
pub use frame::Frame;
pub use own::{OwnZone, own_zones};

use super::lines::Property;

const WALL: &str = "%Y%m%dT%H%M%S";

/// A start or end as an iCalendar file gives it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct When {
    pub at: DateTime<Tz>,
    pub all_day: bool,
}

/// The clock times are read by.
#[derive(Clone)]
pub enum Clock {
    Known(Tz),
    Own(Arc<OwnZone>),
}

impl Clock {
    fn of(property: &Property) -> Self {
        match (&property.own_zone, property.param("TZID")) {
            (Some(own), _) => Clock::Own(own.clone()),
            (None, Some(tzid)) => Clock::Known(zone(tzid)),
            (None, None) => Clock::Known(Tz::LOCAL),
        }
    }

    pub fn wall(&self, at: DateTime<Tz>) -> NaiveDateTime {
        match self {
            Clock::Known(zone) => at.with_timezone(zone).naive_local(),
            Clock::Own(zone) => zone.wall(at),
        }
    }

    pub fn at(&self, wall: NaiveDateTime) -> DateTime<Tz> {
        match self {
            Clock::Known(zone) => at_wall(*zone, wall),
            Clock::Own(zone) => zone.at(wall),
        }
    }

    /// `at` as repeat rules count it. Their library only knows zones by name,
    /// so for a file's own it's told the time on the wall as if that was UTC.
    pub fn counted(&self, at: DateTime<Tz>) -> DateTime<Tz> {
        match self {
            Clock::Known(zone) => at.with_timezone(zone),
            Clock::Own(zone) => zone.wall(at).and_utc().with_timezone(&Tz::UTC),
        }
    }

    /// The instant a rule's `counted` time is.
    pub fn instant(&self, counted: DateTime<Tz>) -> DateTime<Tz> {
        match self {
            Clock::Known(_) => counted,
            Clock::Own(zone) => zone.at(counted.naive_utc()),
        }
    }
}

/// The IANA name of the zone a `TZID` names: that name itself, one wrapped in a
/// vendor's prefix such as `/mozilla.org/20050126_1/Europe/Brussels`, or a
/// Windows name.
pub fn name(tzid: &str) -> Option<&str> {
    let tzid = tzid.trim();
    zones::iana(tzid).or_else(|| {
        std::iter::once(tzid)
            .chain(tzid.match_indices('/').map(|(index, _)| &tzid[index + 1..]))
            .find(|name| chrono_tz::Tz::from_str(name).is_ok())
    })
}

/// The zone a `TZID` names, or the local one when it's none that's known.
pub fn zone(tzid: &str) -> Tz {
    name(tzid)
        .and_then(|name| chrono_tz::Tz::from_str(name).ok())
        .map_or(Tz::LOCAL, Tz::Tz)
}

fn date(value: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(value.get(..8)?, "%Y%m%d").ok()
}

/// The instant a clock on the wall in `zone` shows `wall`, or an hour later
/// when clocks skip that time.
pub fn at_wall(zone: Tz, wall: NaiveDateTime) -> DateTime<Tz> {
    [wall, wall + Duration::hours(1)]
        .iter()
        .find_map(|wall| zone.from_local_datetime(wall).earliest())
        .unwrap_or_else(|| zone.from_utc_datetime(&wall))
}

pub fn midnight(day: NaiveDate) -> DateTime<Tz> {
    at_wall(Tz::LOCAL, day.and_time(chrono::NaiveTime::MIN))
}

pub fn local_date(at: DateTime<Tz>) -> NaiveDate {
    at.with_timezone(&Tz::LOCAL).date_naive()
}

/// Reads a `DATE` or `DATE-TIME` value, by `clock` unless it ends in `Z` for UTC.
pub fn read(value: &str, clock: &Clock) -> Option<When> {
    let value = value.trim();
    if value.len() == 8 {
        return Some(When {
            at: midnight(date(value)?),
            all_day: true,
        });
    }
    let (wall, utc) = match value.strip_suffix(['Z', 'z']) {
        Some(wall) => (wall, true),
        None => (value, false),
    };
    let wall = NaiveDateTime::parse_from_str(wall, WALL).ok()?;
    Some(When {
        at: if utc {
            at_wall(Tz::UTC, wall)
        } else {
            clock.at(wall)
        },
        all_day: false,
    })
}

pub fn of(property: &Property) -> Option<When> {
    let when = read(&property.value, &Clock::of(property))?;
    let all_day = when.all_day || property.param("VALUE") == Some("DATE");
    Some(When { all_day, ..when })
}

/// Every instant a list property such as `EXDATE` names.
pub fn list(property: &Property) -> Vec<DateTime<Tz>> {
    let clock = Clock::of(property);
    property
        .value
        .split(',')
        .filter_map(|value| read(value, &clock))
        .map(|when| when.at)
        .collect()
}

/// A `DURATION` value such as `PT1H30M`, `P1D` or `-PT15M`.
pub fn duration(value: &str) -> Option<Duration> {
    let value = value.trim();
    let (negative, value) = match value.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, value.strip_prefix('+').unwrap_or(value)),
    };
    let mut rest = value.strip_prefix('P')?;
    let mut total = Duration::zero();
    let mut in_time = false;
    while !rest.is_empty() {
        if let Some(after) = rest.strip_prefix('T') {
            in_time = true;
            rest = after;
            continue;
        }
        let digits = rest.find(|character: char| !character.is_ascii_digit())?;
        let amount: i64 = rest[..digits].parse().ok()?;
        let unit = rest[digits..].chars().next()?;
        total += match (unit, in_time) {
            ('W', _) => Duration::weeks(amount),
            ('D', _) => Duration::days(amount),
            ('H', true) => Duration::hours(amount),
            ('M', true) => Duration::minutes(amount),
            ('S', true) => Duration::seconds(amount),
            _ => return None,
        };
        rest = &rest[digits + 1..];
    }
    Some(if negative { -total } else { total })
}

/// The IANA name of the zone this computer is in, to write new events in.
pub fn local_zone() -> Option<String> {
    let named = std::env::var("TZ")
        .ok()
        .map(|zone| zone.trim_start_matches(':').to_owned())
        .or_else(|| {
            let target = std::fs::read_link("/etc/localtime").ok()?;
            let target = target.to_string_lossy();
            Some(target.split_once("zoneinfo/")?.1.to_owned())
        })?;
    chrono_tz::Tz::from_str(&named).is_ok().then_some(named)
}

pub fn instant(milliseconds: i64) -> DateTime<Tz> {
    Utc.timestamp_millis_opt(milliseconds)
        .single()
        .unwrap_or_default()
        .with_timezone(&Tz::UTC)
}

#[cfg(test)]
mod tests {
    use chrono::Duration;

    use rrule::Tz;

    use super::{Clock, duration, read, zone, zones};

    #[test]
    fn zones_are_found_behind_prefixes_and_windows_names() {
        assert_eq!(
            zone("/mozilla.org/20050126_1/Europe/Brussels").to_string(),
            "Europe/Brussels"
        );
        assert_eq!(zone("W. Europe Standard Time").to_string(), "Europe/Berlin");
        assert_eq!(zone("Europe/Tirane").to_string(), "Europe/Tirane");
        assert_eq!(
            zones::windows("Europe/Zagreb"),
            zones::windows("Europe/Warsaw")
        );
    }

    #[test]
    fn times_keep_their_zone() {
        let berlin = Clock::Known(zone("Europe/Berlin"));
        let local = Clock::Known(Tz::LOCAL);
        let early = read("20260329T013000", &berlin).unwrap();
        assert_eq!(early.at.timestamp(), 1_774_744_200);
        let utc = read("20260329T013000Z", &local).unwrap();
        assert_eq!(utc.at.timestamp(), 1_774_747_800);
        let skipped = read("20260329T023000", &berlin).unwrap();
        assert_eq!(skipped.at.timestamp(), 1_774_747_800);
        assert!(read("20260329", &local).unwrap().all_day);
    }

    #[test]
    fn durations_are_read() {
        assert_eq!(duration("PT1H30M"), Some(Duration::minutes(90)));
        assert_eq!(duration("-PT15M"), Some(Duration::minutes(-15)));
        assert_eq!(duration("P1W"), Some(Duration::weeks(1)));
        assert_eq!(duration("P1DT2H"), Some(Duration::hours(26)));
        assert_eq!(duration("1H"), None);
    }
}
