use std::str::FromStr;

use chrono::{DateTime, Duration, NaiveDate, NaiveDateTime, TimeZone, Utc};
use rrule::Tz;

use super::lines::Property;

const WINDOWS_ZONES: [(&str, &str); 12] = [
    ("UTC", "UTC"),
    ("GMT Standard Time", "Europe/London"),
    ("W. Europe Standard Time", "Europe/Berlin"),
    ("Romance Standard Time", "Europe/Paris"),
    ("Central Europe Standard Time", "Europe/Budapest"),
    ("Central European Standard Time", "Europe/Warsaw"),
    ("E. Europe Standard Time", "Europe/Chisinau"),
    ("FLE Standard Time", "Europe/Kyiv"),
    ("Eastern Standard Time", "America/New_York"),
    ("Central Standard Time", "America/Chicago"),
    ("Mountain Standard Time", "America/Denver"),
    ("Pacific Standard Time", "America/Los_Angeles"),
];

/// A start or end as an iCalendar file gives it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct When {
    pub at: DateTime<Tz>,
    pub all_day: bool,
}

/// The zone a `TZID` names: an IANA name, one wrapped in a vendor's prefix
/// such as `/mozilla.org/20050126_1/Europe/Brussels`, or a common Windows
/// name; the local zone when it's none of those.
pub fn zone(tzid: &str) -> Tz {
    let tzid = tzid.trim();
    if let Some((_, iana)) = WINDOWS_ZONES.iter().find(|(windows, _)| *windows == tzid) {
        return Tz::Tz(chrono_tz::Tz::from_str(iana).expect("the table holds IANA names"));
    }
    let parts: Vec<&str> = tzid.split('/').filter(|part| !part.is_empty()).collect();
    (0..parts.len())
        .find_map(|skip| chrono_tz::Tz::from_str(&parts[skip..].join("/")).ok())
        .map_or(Tz::LOCAL, Tz::Tz)
}

fn date(value: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(value.get(..8)?, "%Y%m%d").ok()
}

pub fn midnight(day: NaiveDate) -> DateTime<Tz> {
    let start = day.and_hms_opt(0, 0, 0).expect("midnight exists");
    Tz::LOCAL
        .from_local_datetime(&start)
        .earliest()
        .unwrap_or_else(|| Tz::LOCAL.from_utc_datetime(&start))
}

/// Reads a `DATE` or `DATE-TIME` value, in the zone its `TZID` names, in UTC
/// when it ends in `Z`, and as local time otherwise.
pub fn read(value: &str, tzid: Option<&str>) -> Option<When> {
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
    let wall = NaiveDateTime::parse_from_str(wall, "%Y%m%dT%H%M%S").ok()?;
    let zone = if utc {
        Tz::UTC
    } else {
        tzid.map_or(Tz::LOCAL, zone)
    };
    let at = zone.from_local_datetime(&wall).earliest().or_else(|| {
        zone.from_local_datetime(&(wall + Duration::hours(1)))
            .earliest()
    })?;
    Some(When { at, all_day: false })
}

pub fn of(property: &Property) -> Option<When> {
    let when = read(&property.value, property.param("TZID"))?;
    let all_day = when.all_day || property.param("VALUE") == Some("DATE");
    Some(When { all_day, ..when })
}

/// Every instant a list property such as `EXDATE` names.
pub fn list(property: &Property) -> Vec<DateTime<Tz>> {
    property
        .value
        .split(',')
        .filter_map(|value| read(value, property.param("TZID")))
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

/// Writes an instant the way a property with `TZID` of `zone` wants it, or
/// in UTC with a `Z` when there's no zone to keep.
pub fn write(name: &str, at: DateTime<Tz>, zone: Option<&str>) -> Property {
    match zone {
        Some(tzid) => Property::new(
            name,
            at.with_timezone(&self::zone(tzid))
                .format("%Y%m%dT%H%M%S")
                .to_string(),
        )
        .with("TZID", tzid),
        None => Property::new(
            name,
            at.with_timezone(&Utc).format("%Y%m%dT%H%M%SZ").to_string(),
        ),
    }
}

pub fn write_date(name: &str, at: DateTime<Tz>) -> Property {
    Property::new(
        name,
        at.with_timezone(&Tz::LOCAL).format("%Y%m%d").to_string(),
    )
    .with("VALUE", "DATE")
}

#[cfg(test)]
mod tests {
    use chrono::Duration;

    use super::{duration, read, zone};

    #[test]
    fn zones_are_found_behind_prefixes_and_windows_names() {
        assert_eq!(
            zone("/mozilla.org/20050126_1/Europe/Brussels").to_string(),
            "Europe/Brussels"
        );
        assert_eq!(zone("W. Europe Standard Time").to_string(), "Europe/Berlin");
        assert_eq!(zone("Europe/Tirane").to_string(), "Europe/Tirane");
    }

    #[test]
    fn times_keep_their_zone() {
        let berlin = read("20260329T013000", Some("Europe/Berlin")).unwrap();
        assert_eq!(berlin.at.timestamp(), 1_774_744_200);
        let utc = read("20260329T013000Z", None).unwrap();
        assert_eq!(utc.at.timestamp(), 1_774_747_800);
        let skipped = read("20260329T023000", Some("Europe/Berlin")).unwrap();
        assert_eq!(skipped.at.timestamp(), 1_774_747_800);
        assert!(read("20260329", None).unwrap().all_day);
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
