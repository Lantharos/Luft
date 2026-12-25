use chrono::{Datelike, NaiveDate, NaiveTime};
use serde::{Deserialize, Serialize};

use crate::ics::Rule;
use crate::ics::time::{self, Frame};

const DAYS: [(&str, &str); 7] = [
    ("MO", "monday"),
    ("TU", "tuesday"),
    ("WE", "wednesday"),
    ("TH", "thursday"),
    ("FR", "friday"),
    ("SA", "saturday"),
    ("SU", "sunday"),
];
const PLACES: [(i64, &str); 5] = [
    (1, "first"),
    (2, "second"),
    (3, "third"),
    (4, "fourth"),
    (-1, "last"),
];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Kind {
    Daily,
    Weekly,
    AbsoluteMonthly,
    RelativeMonthly,
    AbsoluteYearly,
    RelativeYearly,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pattern {
    #[serde(rename = "type")]
    kind: Kind,
    interval: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    month: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    day_of_month: Option<u32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    days_of_week: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    first_day_of_week: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    index: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Range {
    #[serde(rename = "type")]
    kind: String,
    start_date: NaiveDate,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    end_date: Option<NaiveDate>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    recurrence_time_zone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    number_of_occurrences: Option<u32>,
}

/// How Microsoft writes the way an event repeats.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Recurrence {
    pattern: Pattern,
    range: Range,
}

fn code(day: &str) -> Option<&'static str> {
    DAYS.iter()
        .find(|(_, name)| name.eq_ignore_ascii_case(day))
        .map(|(code, _)| *code)
}

fn named(code: &str) -> Option<String> {
    DAYS.iter()
        .find(|(own, _)| *own == code)
        .map(|(_, name)| (*name).to_owned())
}

fn weekday(date: NaiveDate) -> String {
    DAYS[date.weekday().num_days_from_monday() as usize]
        .1
        .to_owned()
}

impl Recurrence {
    pub fn starts(&self) -> NaiveDate {
        self.range.start_date
    }

    /// The same as an iCalendar rule for an event whose times are in `frame`.
    pub fn rule(&self, frame: &Frame) -> Option<Rule> {
        let pattern = &self.pattern;
        let days: Vec<&str> = pattern
            .days_of_week
            .iter()
            .map(|day| code(day))
            .collect::<Option<_>>()?;
        let place = || {
            let index = pattern.index.as_deref().unwrap_or("first");
            PLACES
                .iter()
                .find(|(_, name)| *name == index)
                .map(|(place, _)| *place)
        };
        let frequency = match pattern.kind {
            Kind::Daily => "DAILY",
            Kind::Weekly => "WEEKLY",
            Kind::AbsoluteMonthly | Kind::RelativeMonthly => "MONTHLY",
            Kind::AbsoluteYearly | Kind::RelativeYearly => "YEARLY",
        };
        let mut rule = Rule::new(&[("FREQ", frequency.to_owned())]);
        if pattern.interval > 1 {
            rule.set("INTERVAL", pattern.interval.to_string());
        }
        if matches!(pattern.kind, Kind::AbsoluteYearly | Kind::RelativeYearly) {
            rule.set("BYMONTH", pattern.month?.to_string());
        }
        match pattern.kind {
            Kind::Daily => {}
            Kind::Weekly => {
                rule.set("BYDAY", days.join(","));
                let first = pattern.first_day_of_week.as_deref().unwrap_or("sunday");
                rule.set("WKST", code(first)?);
            }
            Kind::AbsoluteMonthly | Kind::AbsoluteYearly => {
                rule.set("BYMONTHDAY", pattern.day_of_month?.to_string());
            }
            Kind::RelativeMonthly | Kind::RelativeYearly => match days.as_slice() {
                [day] => rule.set("BYDAY", format!("{}{day}", place()?)),
                several => {
                    rule.set("BYDAY", several.join(","));
                    rule.set("BYSETPOS", place()?.to_string());
                }
            },
        }
        match self.range.kind.as_str() {
            "endDate" => {
                let end = NaiveTime::from_hms_opt(23, 59, 59)?;
                let end = frame.at(self.range.end_date?.and_time(end));
                let frame = match frame {
                    Frame::Zone(_) => &Frame::Utc,
                    frame => frame,
                };
                rule.set("UNTIL", frame.value(end));
            }
            "numbered" => rule.set("COUNT", self.range.number_of_occurrences?.to_string()),
            _ => {}
        }
        Some(rule)
    }

    /// How Microsoft would write `rule` for an event that starts on `start` in
    /// `frame`, or none when it can't.
    pub fn of(rule: &Rule, start: NaiveDate, frame: &Frame, zone: &str) -> Option<Self> {
        if !rule.has_only(&[
            "FREQ",
            "INTERVAL",
            "WKST",
            "COUNT",
            "UNTIL",
            "BYDAY",
            "BYMONTHDAY",
            "BYMONTH",
            "BYSETPOS",
        ]) {
            return None;
        }
        let listed: Vec<&str> = rule
            .get("BYDAY")
            .map(|days| days.split(',').collect())
            .unwrap_or_default();
        let plain: Option<Vec<String>> = listed.iter().map(|day| named(day)).collect();
        let mut pattern = Pattern {
            kind: Kind::Daily,
            interval: rule.interval(),
            month: None,
            day_of_month: None,
            days_of_week: Vec::new(),
            first_day_of_week: None,
            index: None,
        };
        let frequency = rule.get("FREQ")?;
        match frequency {
            "DAILY" | "WEEKLY" => {
                if ["BYMONTHDAY", "BYMONTH", "BYSETPOS"]
                    .iter()
                    .any(|key| rule.get(key).is_some())
                {
                    return None;
                }
                if frequency == "WEEKLY" || !listed.is_empty() {
                    if frequency == "DAILY" && pattern.interval > 1 {
                        return None;
                    }
                    pattern.kind = Kind::Weekly;
                    pattern.days_of_week = plain
                        .filter(|days| !days.is_empty())
                        .or_else(|| listed.is_empty().then(|| vec![weekday(start)]))?;
                    pattern.first_day_of_week = Some(named(rule.get("WKST").unwrap_or("MO"))?);
                }
            }
            "MONTHLY" | "YEARLY" => {
                let yearly = frequency == "YEARLY";
                if yearly {
                    pattern.month = Some(match rule.get("BYMONTH") {
                        Some(month) => month.parse().ok()?,
                        None if listed.is_empty() => start.month(),
                        None => return None,
                    });
                } else if rule.get("BYMONTH").is_some() {
                    return None;
                }
                if listed.is_empty() {
                    if rule.get("BYSETPOS").is_some() {
                        return None;
                    }
                    pattern.kind = if yearly {
                        Kind::AbsoluteYearly
                    } else {
                        Kind::AbsoluteMonthly
                    };
                    pattern.day_of_month = Some(match rule.get("BYMONTHDAY") {
                        Some(day) => day.parse().ok()?,
                        None => start.day(),
                    });
                } else {
                    if rule.get("BYMONTHDAY").is_some() {
                        return None;
                    }
                    pattern.kind = if yearly {
                        Kind::RelativeYearly
                    } else {
                        Kind::RelativeMonthly
                    };
                    let (place, days) = match (rule.get("BYSETPOS"), listed.as_slice()) {
                        (Some(place), _) => (place, plain?),
                        (None, [day]) => {
                            let (place, day) = day.split_at_checked(day.len().checked_sub(2)?)?;
                            (place, vec![named(day)?])
                        }
                        _ => return None,
                    };
                    let place: i64 = place.parse().ok()?;
                    pattern.days_of_week = days;
                    pattern.index = PLACES
                        .iter()
                        .find(|(own, _)| *own == place)
                        .map(|(_, name)| Some((*name).to_owned()))?;
                }
            }
            _ => return None,
        }
        let mut range = Range {
            kind: "noEnd".to_owned(),
            start_date: start,
            end_date: None,
            recurrence_time_zone: Some(zone.to_owned()),
            number_of_occurrences: None,
        };
        if let Some(count) = rule.get("COUNT") {
            range.kind = "numbered".to_owned();
            range.number_of_occurrences = Some(count.parse().ok()?);
        } else if let Some(until) = rule.get("UNTIL") {
            let tzid = match frame {
                Frame::Zone(tzid) => Some(tzid.as_str()),
                _ => None,
            };
            range.kind = "endDate".to_owned();
            range.end_date = Some(frame.wall(time::read(until, tzid)?.at).date());
        }
        Some(Self { pattern, range })
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{Frame, Recurrence, Rule};

    #[test]
    fn rules_survive_the_way_to_microsoft_and_back() {
        let zone = Frame::Zone("Europe/Zagreb".to_owned());
        let start = "2026-11-10".parse().unwrap();
        for (rule, expected) in [
            ("FREQ=DAILY;INTERVAL=3", "daily"),
            (
                "FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH;WKST=MO;COUNT=8",
                "weekly",
            ),
            (
                "FREQ=MONTHLY;BYMONTHDAY=10;UNTIL=20270110T225959Z",
                "absoluteMonthly",
            ),
            ("FREQ=MONTHLY;BYDAY=2TU", "relativeMonthly"),
            (
                "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
                "relativeMonthly",
            ),
            ("FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=10", "absoluteYearly"),
            ("FREQ=YEARLY;BYMONTH=11;BYDAY=-1TU", "relativeYearly"),
        ] {
            let written = Recurrence::of(
                &Rule::parse(rule),
                start,
                &zone,
                "Central European Standard Time",
            )
            .unwrap();
            let json = serde_json::to_value(&written).unwrap();
            assert_eq!(json["pattern"]["type"], expected);
            let read: Recurrence = serde_json::from_value(json).unwrap();
            assert_eq!(read.rule(&zone).unwrap().text(), rule);
        }
    }

    #[test]
    fn short_rules_get_their_day_from_the_start() {
        let start = "2026-11-10".parse().unwrap();
        let weekly = Recurrence::of(&Rule::parse("FREQ=WEEKLY"), start, &Frame::Utc, "UTC");
        assert_eq!(
            serde_json::to_value(weekly).unwrap(),
            json!({
                "pattern": {
                    "type": "weekly",
                    "interval": 1,
                    "daysOfWeek": ["tuesday"],
                    "firstDayOfWeek": "monday",
                },
                "range": {
                    "type": "noEnd",
                    "startDate": "2026-11-10",
                    "recurrenceTimeZone": "UTC",
                },
            })
        );
    }

    #[test]
    fn what_outlook_cannot_repeat_is_left() {
        let start = "2026-11-10".parse().unwrap();
        for rule in [
            "FREQ=HOURLY",
            "FREQ=MONTHLY;BYMONTHDAY=1,15",
            "FREQ=MONTHLY;BYMONTHDAY=-1",
            "FREQ=YEARLY;BYWEEKNO=20",
        ] {
            let rule = Rule::parse(rule);
            assert_eq!(Recurrence::of(&rule, start, &Frame::Utc, "UTC"), None);
        }
    }
}
