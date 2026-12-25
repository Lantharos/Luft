use std::fs;

use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, NaiveTime, Weekday};

use super::super::component::Component;
use super::super::lines::Property;
use super::{WALL, name};

const ZONEINFO: &str = "/usr/share/zoneinfo";
const REFERENCE_YEAR: i32 = 1970;
const WEEKDAYS: [(&str, Weekday); 7] = [
    ("SU", Weekday::Sun),
    ("MO", Weekday::Mon),
    ("TU", Weekday::Tue),
    ("WE", Weekday::Wed),
    ("TH", Weekday::Thu),
    ("FR", Weekday::Fri),
    ("SA", Weekday::Sat),
];

/// A `VTIMEZONE` for `tzid`, which calendar servers want beside every time in
/// a zone, saying how the zone changes its clocks from now on.
pub fn definition(tzid: &str) -> Option<Component> {
    let file = fs::read(format!("{ZONEINFO}/{}", name(tzid)?)).ok()?;
    let text = String::from_utf8_lossy(&file);
    from_rule(tzid, text.trim_end().rsplit('\n').next()?)
}

struct Name<'a> {
    name: &'a str,
    offset: i32,
}

/// The nth weekday of a month and the time of day a clock change comes at.
struct Change {
    month: u32,
    week: u32,
    weekday: usize,
    after: Duration,
}

/// Reads the POSIX rule at the end of a zone's file, such as
/// `CET-1CEST,M3.5.0,M10.5.0/3`.
fn from_rule(tzid: &str, rule: &str) -> Option<Component> {
    let mut zone = Component::new("VTIMEZONE");
    zone.properties.push(Property::new("TZID", tzid));
    let (standard, rest) = named(rule, None)?;
    if rest.is_empty() {
        zone.children.push(always(&standard));
        return Some(zone);
    }
    let (daylight, rest) = named(rest, Some(standard.offset + 3600))?;
    let mut changes = rest.strip_prefix(',')?.split(',');
    let (begins, ends) = (change(changes.next()?)?, change(changes.next()?)?);
    zone.children
        .push(observance("DAYLIGHT", &standard, &daylight, &begins)?);
    zone.children
        .push(observance("STANDARD", &daylight, &standard, &ends)?);
    Some(zone)
}

fn named(text: &str, usual: Option<i32>) -> Option<(Name<'_>, &str)> {
    let (name, rest) = match text.strip_prefix('<') {
        Some(quoted) => quoted.split_once('>')?,
        None => text.split_at(
            text.find(|character: char| !character.is_ascii_alphabetic())
                .unwrap_or(text.len()),
        ),
    };
    let end = rest.find(',').unwrap_or(rest.len());
    let length = rest[..end]
        .find(|character: char| !(character.is_ascii_digit() || "+-:".contains(character)))
        .unwrap_or(end);
    let offset = match (&rest[..length], usual) {
        ("", usual) => usual?,
        (written, _) => -i32::try_from(clock(written)?.num_seconds()).ok()?,
    };
    Some((Name { name, offset }, &rest[length..]))
}

fn clock(text: &str) -> Option<Duration> {
    let (sign, digits) = match text.strip_prefix('-') {
        Some(rest) => (-1, rest),
        None => (1, text.strip_prefix('+').unwrap_or(text)),
    };
    let mut seconds = 0;
    for (part, unit) in digits.split(':').zip([3600, 60, 1]) {
        seconds += part.parse::<i64>().ok()? * unit;
    }
    Some(Duration::seconds(sign * seconds))
}

fn change(text: &str) -> Option<Change> {
    let (date, time) = text.split_once('/').unwrap_or((text, "2"));
    let mut parts = date.strip_prefix('M')?.split('.');
    Some(Change {
        month: parts.next()?.parse().ok()?,
        week: parts.next()?.parse().ok()?,
        weekday: parts.next()?.parse().ok()?,
        after: clock(time)?,
    })
}

fn offset(seconds: i32) -> String {
    let (sign, seconds) = if seconds < 0 {
        ('-', -seconds)
    } else {
        ('+', seconds)
    };
    let (hours, minutes, rest) = (seconds / 3600, seconds / 60 % 60, seconds % 60);
    match rest {
        0 => format!("{sign}{hours:02}{minutes:02}"),
        rest => format!("{sign}{hours:02}{minutes:02}{rest:02}"),
    }
}

fn observed(kind: &str, start: NaiveDateTime, from: i32, to: &Name) -> Component {
    let mut observed = Component::new(kind);
    observed.properties = vec![
        Property::new("DTSTART", start.format(WALL).to_string()),
        Property::new("TZOFFSETFROM", offset(from)),
        Property::new("TZOFFSETTO", offset(to.offset)),
        Property::new("TZNAME", to.name),
    ];
    observed
}

fn always(standard: &Name) -> Component {
    let start = NaiveDate::from_ymd_opt(REFERENCE_YEAR, 1, 1)
        .expect("the reference year has a first day")
        .and_time(NaiveTime::MIN);
    observed("STANDARD", start, standard.offset, standard)
}

fn days_in(year: i32, month: u32) -> Option<u32> {
    let next = match month {
        12 => NaiveDate::from_ymd_opt(year + 1, 1, 1),
        month => NaiveDate::from_ymd_opt(year, month + 1, 1),
    };
    Some(next?.pred_opt()?.day())
}

/// The clock change from `from` to `to` every year. One that comes on the day
/// before or after its weekday is written by the days of the month it can fall on.
/// One at the end of a last weekday, which may end the month too, is written as
/// that day's last second.
fn observance(kind: &str, from: &Name, to: &Name, change: &Change) -> Option<Component> {
    let length = i64::from(days_in(REFERENCE_YEAR, change.month)?);
    let week = i64::from(change.week);
    let first = if change.week == 5 {
        length - 6
    } else {
        7 * (week - 1) + 1
    };
    let after = match change.week {
        5 => change.after.num_seconds().min(86_399),
        _ => change.after.num_seconds(),
    };
    let later = after.div_euclid(86_400);
    let time = NaiveTime::from_num_seconds_from_midnight_opt(
        u32::try_from(after.rem_euclid(86_400)).ok()?,
        0,
    )?;
    let weekday = (i64::try_from(change.weekday).ok()? + later).rem_euclid(7) as usize;
    let (code, weekday) = *WEEKDAYS.get(weekday)?;
    let days = first + later..first + later + 7;
    let on = match (later, change.week) {
        (0, 5) => format!("BYDAY=-1{code}"),
        (0, week) => format!("BYDAY={week}{code}"),
        _ => {
            let days: Vec<String> = days.clone().map(|day| day.to_string()).collect();
            format!("BYDAY={code};BYMONTHDAY={}", days.join(","))
        }
    };
    let start = days
        .filter_map(|day| {
            NaiveDate::from_ymd_opt(REFERENCE_YEAR, change.month, u32::try_from(day).ok()?)
        })
        .find(|day| day.weekday() == weekday)?;
    let mut observed = observed(kind, start.and_time(time), from.offset, to);
    observed.properties.push(Property::new(
        "RRULE",
        format!("FREQ=YEARLY;BYMONTH={};{on}", change.month),
    ));
    Some(observed)
}

#[cfg(test)]
mod tests {
    use super::from_rule;

    fn written(rule: &str) -> String {
        from_rule("Zone", rule).unwrap().written()
    }

    #[test]
    fn clock_changes_are_written_as_yearly_rules() {
        let zagreb = written("CET-1CEST,M3.5.0,M10.5.0/3");
        for line in [
            "BEGIN:DAYLIGHT\r\nDTSTART:19700329T020000\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nTZNAME:CEST\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\n",
            "BEGIN:STANDARD\r\nDTSTART:19701025T030000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nTZNAME:CET\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\n",
        ] {
            assert!(zagreb.contains(line), "{zagreb}");
        }
        assert!(written("<+0545>-5:45").contains("TZOFFSETTO:+0545\r\nTZNAME:+0545"));
    }

    #[test]
    fn changes_on_the_day_beside_a_weekday_keep_their_dates() {
        let jerusalem = written("IST-2IDT,M3.4.4/26,M10.5.0");
        assert!(jerusalem.contains("DTSTART:19700327T020000"), "{jerusalem}");
        assert!(jerusalem.contains("BYMONTH=3;BYDAY=FR;BYMONTHDAY=23,24,25,26,27,28,29"));
        let nuuk = written("<-02>2<-01>,M3.5.0/-1,M10.5.0/0");
        assert!(nuuk.contains("DTSTART:19700328T230000"), "{nuuk}");
        assert!(nuuk.contains("BYMONTH=3;BYDAY=SA;BYMONTHDAY=24,25,26,27,28,29,30"));
        let cairo = written("EET-2EEST,M4.5.5/0,M10.5.4/24");
        assert!(cairo.contains("DTSTART:19701029T235959"), "{cairo}");
        assert!(cairo.contains("BYMONTH=10;BYDAY=-1TH"));
    }
}
