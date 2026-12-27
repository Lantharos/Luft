use chrono::{Datelike, Days, Duration, Months, NaiveDate, NaiveDateTime, Timelike, Utc, Weekday};
use luft_calendar::types::Repeat;
use rrule::{RRule, Tz, Unvalidated};

use super::expand::rule_in_utc;
use super::time::{self, Clock, When};

const DAYS: [&str; 7] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
/// Every month has these.
const SAFE_DAYS: std::ops::RangeInclusive<i64> = 1..=28;

/// A repeat rule, its parts in the order and words they were written in.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Rule(Vec<(String, String)>);

fn code(weekday: Weekday) -> &'static str {
    DAYS[weekday.num_days_from_monday() as usize]
}

/// A `BYDAY` entry: its ordinal, such as the `-1` of `-1SU`, and its weekday.
fn weekday(entry: &str) -> Option<(Option<i64>, i64)> {
    let entry = entry.trim();
    let (ordinal, day) = entry.split_at_checked(entry.len().checked_sub(2)?)?;
    let day = DAYS.iter().position(|code| *code == day)?;
    let ordinal = match ordinal {
        "" => None,
        written => Some(written.parse().ok()?),
    };
    Some((ordinal, day as i64))
}

/// The same weekday in every month `day` can stand for: its place counted from
/// the end when `from_end` and it's in the last week, and from the start otherwise.
fn place_in_month(day: NaiveDate, from_end: bool) -> i64 {
    let last_week = (day + Days::new(7)).month() != day.month();
    let week = i64::from(day.day0() / 7 + 1);
    if last_week && (from_end || week == 5) {
        -1
    } else {
        week
    }
}

impl Rule {
    pub fn parse(text: &str) -> Self {
        Self(
            text.trim()
                .split(';')
                .filter_map(|part| part.split_once('='))
                .map(|(key, value)| (key.trim().to_ascii_uppercase(), value.trim().to_uppercase()))
                .collect(),
        )
    }

    /// The rule that repeats as `repeat` says, unless that's never or in a way
    /// it can't say.
    pub fn simple(repeat: Repeat) -> Option<Self> {
        let frequency = match repeat {
            Repeat::Daily => "DAILY",
            Repeat::Weekly => "WEEKLY",
            Repeat::Monthly => "MONTHLY",
            Repeat::Yearly => "YEARLY",
            Repeat::Never | Repeat::Custom => return None,
        };
        Some(Self(vec![("FREQ".to_owned(), frequency.to_owned())]))
    }

    /// The rule for an event that starts at `start`, with a last day in the form such
    /// an event needs, or none when it can't repeat that way.
    pub fn fitted(mut self, start: &When) -> Option<Self> {
        let clock = Clock::Known(Tz::LOCAL);
        if let Some(until) = self.get("UNTIL").filter(|_| !start.all_day) {
            let until = time::read(until, &clock)?;
            if until.all_day {
                let after = time::midnight(time::local_date(until.at) + Days::new(1));
                let last = (after - Duration::seconds(1)).with_timezone(&Utc);
                self.set("UNTIL", last.format("%Y%m%dT%H%M%SZ").to_string());
            }
        }
        rule_in_utc(&self.text(), start, &clock)
            .parse::<RRule<Unvalidated>>()
            .ok()?
            .validate(start.at)
            .ok()?;
        Some(self)
    }

    pub fn text(&self) -> String {
        let parts: Vec<String> = self
            .0
            .iter()
            .map(|(key, value)| format!("{key}={value}"))
            .collect();
        parts.join(";")
    }

    pub fn get(&self, key: &str) -> Option<&str> {
        self.0
            .iter()
            .find(|(name, _)| name == key)
            .map(|(_, value)| value.as_str())
    }

    pub fn has_only(&self, keys: &[&str]) -> bool {
        self.0.iter().all(|(key, _)| keys.contains(&key.as_str()))
    }

    pub fn set(&mut self, key: &str, value: impl Into<String>) {
        let value = value.into();
        match self.0.iter_mut().find(|(name, _)| name == key) {
            Some(part) => part.1 = value,
            None => self.0.push((key.to_owned(), value)),
        }
    }

    pub fn without(mut self, key: &str) -> Self {
        self.0.retain(|(name, _)| name != key);
        self
    }

    pub fn interval(&self) -> u32 {
        self.get("INTERVAL")
            .and_then(|interval| interval.parse().ok())
            .unwrap_or(1)
    }

    /// The numbers of a list such as `BYMONTHDAY=1,15`; none when it's missing
    /// or holds something else.
    pub fn numbers(&self, key: &str) -> Vec<i64> {
        self.get(key)
            .map(|value| value.split(',').map(str::parse).collect())
            .and_then(Result::ok)
            .unwrap_or_default()
    }

    /// How an event first on `first` repeats by this rule.
    pub fn repeat(&self, first: NaiveDate) -> Repeat {
        let is = |key: &str, expected: String| self.get(key).is_none_or(|value| value == expected);
        let (repeat, may_have): (_, &[&str]) = match self.get("FREQ") {
            Some("DAILY") => (Repeat::Daily, &[]),
            Some("WEEKLY") => (Repeat::Weekly, &["BYDAY"]),
            Some("MONTHLY") => (Repeat::Monthly, &["BYMONTHDAY"]),
            Some("YEARLY") => (Repeat::Yearly, &["BYMONTHDAY", "BYMONTH"]),
            _ => return Repeat::Custom,
        };
        let known = [&["FREQ", "INTERVAL", "WKST"], may_have].concat();
        if self.has_only(&known)
            && self.interval() == 1
            && is("BYDAY", code(first.weekday()).to_owned())
            && is("BYMONTHDAY", first.day().to_string())
            && is("BYMONTH", first.month().to_string())
        {
            repeat
        } else {
            Repeat::Custom
        }
    }

    /// The rule for a series whose first occurrence moves from `from` to `to`,
    /// or none when no rule says that.
    pub fn moved(&self, from: NaiveDateTime, to: NaiveDateTime) -> Option<Self> {
        let mut rule = self.clone();
        for (key, from, to) in [
            ("BYHOUR", from.hour(), to.hour()),
            ("BYMINUTE", from.minute(), to.minute()),
            ("BYSECOND", from.second(), to.second()),
        ] {
            if from != to && rule.get(key).is_some() {
                rule.replace(key, i64::from(from), i64::from(to))?;
            }
        }
        let (from, to) = (from.date(), to.date());
        if from == to {
            return Some(rule);
        }
        if rule.get("BYYEARDAY").is_some() || rule.get("BYWEEKNO").is_some() {
            return None;
        }
        match rule.get("FREQ")? {
            "DAILY" | "WEEKLY" => rule.turn_weekdays((to - from).num_days())?,
            "MONTHLY" => rule.move_in_month(from, to)?,
            "YEARLY" => {
                if rule.get("BYMONTH").is_some() {
                    rule.replace("BYMONTH", from.month().into(), to.month().into())?;
                } else if rule.get("BYDAY").is_some() {
                    return None;
                }
                rule.move_in_month(from, to)?;
            }
            _ if rule.has_only(&["FREQ", "INTERVAL", "COUNT", "UNTIL", "WKST"]) => {}
            _ => return None,
        }
        Some(rule)
    }

    fn replace(&mut self, key: &str, from: i64, to: i64) -> Option<()> {
        (self.numbers(key) == [from]).then(|| self.set(key, to.to_string()))
    }

    /// Moves every weekday, and the one weeks start on, by the same days, so
    /// days of one week stay in one.
    fn turn_weekdays(&mut self, days: i64) -> Option<()> {
        if self.get("BYMONTHDAY").is_some() || self.get("BYMONTH").is_some() {
            return None;
        }
        let turn = |day: i64| DAYS[(day + days).rem_euclid(7) as usize];
        if let Some(listed) = self.get("BYDAY") {
            let turned: Option<Vec<&str>> = listed
                .split(',')
                .map(|entry| match weekday(entry)? {
                    (None, day) => Some(turn(day)),
                    _ => None,
                })
                .collect();
            self.set("BYDAY", turned?.join(","));
        }
        if self.interval() > 1 && self.get("BYDAY").is_some() {
            let (_, start) = weekday(self.get("WKST").unwrap_or("MO"))?;
            self.set("WKST", turn(start));
        }
        Some(())
    }

    fn move_in_month(&mut self, from: NaiveDate, to: NaiveDate) -> Option<()> {
        match (self.get("BYMONTHDAY"), self.get("BYDAY")) {
            (None, None) => Some(()),
            (Some(_), None) if self.get("BYSETPOS").is_none() => {
                let days = self.numbers("BYMONTHDAY");
                let moved: Vec<i64> = match days.as_slice() {
                    [_] => vec![to.day().into()],
                    several => {
                        let by = (to - from).num_days();
                        several.iter().map(|day| day + by).collect()
                    }
                };
                let expressible =
                    days.len() == 1 || days.iter().chain(&moved).all(|day| SAFE_DAYS.contains(day));
                let moved: Vec<String> = moved.iter().map(i64::to_string).collect();
                expressible.then(|| self.set("BYMONTHDAY", moved.join(",")))
            }
            (None, Some(listed)) => {
                let (ordinal, _) = weekday(listed)?;
                let position = self.numbers("BYSETPOS");
                let place = match (ordinal, position.as_slice()) {
                    (Some(place), []) => place,
                    (None, [place]) => *place,
                    _ => return None,
                };
                let place = place_in_month(to, place < 0);
                self.set("BYDAY", format!("{place}{}", code(to.weekday())));
                self.0.retain(|(key, _)| key != "BYSETPOS");
                Some(())
            }
            _ => None,
        }
    }
}

/// When a series repeating as `repeat` starts, so that it has `shown` and
/// nothing before `not_before`.
pub fn first(repeat: Repeat, shown: NaiveDate, not_before: NaiveDate) -> NaiveDate {
    if shown <= not_before {
        return shown;
    }
    let step = match repeat {
        Repeat::Daily => return not_before,
        Repeat::Weekly => {
            let ahead = (shown - not_before).num_days() % 7;
            return not_before + Days::new(ahead as u64);
        }
        Repeat::Monthly => 1,
        Repeat::Yearly => 12,
        Repeat::Never | Repeat::Custom => return shown,
    };
    let months = (shown.year() - not_before.year()) * 12 + shown.month0() as i32
        - not_before.month0() as i32;
    let mut back = months as u32 / step * step;
    loop {
        match shown.checked_sub_months(Months::new(back)) {
            Some(date) if date.day() == shown.day() && date >= not_before => return date,
            _ => back -= step,
        }
    }
}

#[cfg(test)]
mod tests {
    use chrono::{NaiveDate, NaiveDateTime};
    use luft_calendar::types::Repeat;

    use super::{Rule, first};

    fn at(day: &str) -> NaiveDateTime {
        format!("{day}T09:30:00").parse().unwrap()
    }

    fn day(day: &str) -> NaiveDate {
        day.parse().unwrap()
    }

    fn moved(rule: &str, from: &str, to: &str) -> Option<String> {
        Rule::parse(rule)
            .moved(at(from), at(to))
            .map(|rule| rule.text())
    }

    #[test]
    fn only_rules_the_dialog_offers_have_a_name() {
        let tuesday = day("2026-03-31");
        for (rule, repeat) in [
            ("FREQ=WEEKLY;WKST=SU;BYDAY=TU", Repeat::Weekly),
            ("FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=31", Repeat::Monthly),
            ("FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=31", Repeat::Yearly),
            ("FREQ=WEEKLY;BYDAY=TU,TH", Repeat::Custom),
            ("FREQ=DAILY;INTERVAL=2", Repeat::Custom),
            ("FREQ=DAILY;COUNT=5", Repeat::Custom),
            ("FREQ=MONTHLY;BYDAY=-1TU", Repeat::Custom),
        ] {
            assert_eq!(Rule::parse(rule).repeat(tuesday), repeat, "{rule}");
        }
    }

    #[test]
    fn rules_follow_their_event_to_another_day() {
        for (rule, from, to, expected) in [
            (
                "FREQ=WEEKLY;BYDAY=MO,WE",
                "2026-11-02",
                "2026-11-03",
                "FREQ=WEEKLY;BYDAY=TU,TH",
            ),
            (
                "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR",
                "2026-11-02",
                "2026-11-05",
                "FREQ=WEEKLY;INTERVAL=2;BYDAY=TH,MO;WKST=TH",
            ),
            (
                "FREQ=MONTHLY;BYDAY=2TU",
                "2026-11-10",
                "2026-11-18",
                "FREQ=MONTHLY;BYDAY=3WE",
            ),
            (
                "FREQ=MONTHLY;BYDAY=FR;BYSETPOS=-1",
                "2026-11-27",
                "2026-11-26",
                "FREQ=MONTHLY;BYDAY=-1TH",
            ),
            (
                "FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=30",
                "2026-11-30",
                "2026-12-01",
                "FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=1",
            ),
        ] {
            assert_eq!(moved(rule, from, to).as_deref(), Some(expected));
        }
    }

    #[test]
    fn rules_no_other_day_can_say_stay() {
        for rule in [
            "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
            "FREQ=YEARLY;BYWEEKNO=20;BYDAY=MO",
            "FREQ=MONTHLY;BYMONTHDAY=1,28",
        ] {
            assert_eq!(moved(rule, "2026-11-02", "2026-11-03"), None, "{rule}");
        }
    }

    #[test]
    fn a_new_rule_starts_where_the_old_one_did_and_keeps_the_day_shown() {
        let began = day("2026-01-05");
        assert_eq!(
            first(Repeat::Weekly, day("2026-07-08"), began),
            day("2026-01-07")
        );
        assert_eq!(
            first(Repeat::Monthly, day("2026-08-31"), began),
            day("2026-01-31")
        );
        assert_eq!(
            first(Repeat::Yearly, day("2027-01-04"), began),
            day("2027-01-04")
        );
        assert_eq!(first(Repeat::Daily, day("2026-07-08"), began), began);
    }
}
