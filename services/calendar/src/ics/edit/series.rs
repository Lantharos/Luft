use std::collections::{HashMap, HashSet};
use std::fmt;

use chrono::{DateTime, Duration, NaiveDateTime, NaiveTime};
use luft_calendar::types::{Event, EventDraft, Repeat};
use rrule::Tz;

use super::super::alarm::{reminder, set_reminder};
use super::super::component::Component;
use super::super::expand::{Length, Span, rule_set, slot_of, span};
use super::super::lines::Property;
use super::super::rule::{Rule, first};
use super::super::time::{self, Clock, Frame};
use super::one::frame_after;
use super::{
    Change, change_one, detach, is_event, is_master, repeats, set_place, set_text, set_times, touch,
};

/// How many occurrences are matched up one by one when a series moves.
const MOST_MATCHED: u16 = 5000;

/// A series whose rule can't be said for the day it would move to.
#[derive(Debug, PartialEq, Eq)]
pub struct FixedRepeat;

impl fmt::Display for FixedRepeat {
    fn fmt(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
        formatter.write_str("This event repeats in a way that can't move to another day.")
    }
}

impl std::error::Error for FixedRepeat {}

/// How far everything in a series moves, by the clock on the wall so that it
/// keeps its hour when clocks change, and how long it lasts now if that changed.
struct Shift {
    old: Frame,
    new: Frame,
    from: DateTime<Tz>,
    to: DateTime<Tz>,
    lasts: Option<Length>,
}

impl Shift {
    fn wall(&self, at: DateTime<Tz>) -> NaiveDateTime {
        if self.new == self.old {
            self.old.wall(at)
        } else {
            at.with_timezone(&Tz::LOCAL).naive_local()
        }
    }

    fn apply(&self, at: DateTime<Tz>) -> DateTime<Tz> {
        let (at, from, to) = (self.wall(at), self.wall(self.from), self.wall(self.to));
        if self.new == Frame::Days {
            let day = at.date() + (to.date() - from.date());
            self.new.at(day.and_time(NaiveTime::MIN))
        } else if self.new == self.old {
            self.new.at(at + (to - from))
        } else {
            time::at_wall(Tz::LOCAL, at + (to - from))
        }
    }
}

/// Where each occurrence of a series goes: to the same place in the new rule,
/// or as far as the rest when the old rule never had it.
struct Slots {
    shift: Shift,
    matched: HashMap<i64, DateTime<Tz>>,
}

impl Slots {
    fn of(&self, slot: DateTime<Tz>) -> DateTime<Tz> {
        self.matched
            .get(&slot.timestamp())
            .copied()
            .unwrap_or_else(|| self.shift.apply(slot))
    }
}

fn until_of(rule: &Rule, start: &Span, clock: &Clock) -> Option<DateTime<Tz>> {
    let until = time::read(rule.get("UNTIL")?, clock)?;
    Some(if until.all_day || start.start.all_day {
        Length::Days(1).end(until.at) - Duration::seconds(1)
    } else {
        until.at
    })
}

/// Changes a whole repeating event by as much as the occurrence that was shown
/// changed. Occurrences that were deleted or changed on their own keep that,
/// also when the series moves. Returns the slot the shown occurrence is in now.
pub fn change_all(
    calendar: &mut Component,
    uid: &str,
    slot: Option<DateTime<Tz>>,
    shown: &Event,
    change: &Change,
    new: &EventDraft,
) -> Result<Option<DateTime<Tz>>, FixedRepeat> {
    let master = calendar
        .children
        .iter()
        .position(|event| is_master(event, uid));
    let Some(index) =
        master.filter(|index| repeats(&calendar.children[*index]) || change.repeat.is_some())
    else {
        change_one(calendar, uid, slot, change, new);
        return Ok(slot);
    };
    let before = calendar.children[index].clone();
    let Some(old) = span(&before) else {
        return Ok(slot);
    };
    if change.repeat == Some(Repeat::Never) {
        if let Some(alone) = slot.and_then(|slot| detach(calendar, uid, slot)) {
            *calendar = alone;
        }
        change_one(calendar, uid, None, change, new);
        return Ok(None);
    }
    let mut now = slot;
    if change.times || change.repeat.is_some() {
        let frame = before.get("DTSTART").map_or(Frame::Floating, Frame::of);
        let (from, to) = (time::instant(shown.start), time::instant(new.start));
        let lasted = Length::between(from, time::instant(shown.end), shown.all_day);
        let lasts = Length::between(to, time::instant(new.end), new.all_day);
        let shift = Shift {
            new: frame_after(&frame, new.all_day),
            old: frame,
            from,
            to,
            lasts: Some(lasts).filter(|lasts| *lasts != lasted),
        };
        now = Some(match change.repeat {
            Some(repeat) => repeat_anew(calendar, index, uid, shift, &old, repeat),
            None => move_series(calendar, index, uid, shift, &old, slot)?,
        });
    }
    for event in calendar
        .children
        .iter_mut()
        .filter(|event| is_event(event, uid))
    {
        let edited = slot.is_some() && slot_of(event) == now;
        describe(event, &before, change, edited || is_master(event, uid));
        if !change.only_reminder() {
            touch(event);
        }
    }
    super::define_zones(calendar);
    Ok(now)
}

/// Gives an event its new title, place and reminder, unless it's an occurrence
/// that has its own.
fn describe(event: &mut Component, before: &Component, change: &Change, always: bool) {
    let same = |event: &Component, name: &str| always || event.text(name) == before.text(name);
    if let Some(title) = change.title.as_deref()
        && same(event, "SUMMARY")
    {
        set_text(event, "SUMMARY", Some(title));
    }
    if let Some(location) = &change.location
        && same(event, "LOCATION")
    {
        set_place(event, location.as_deref());
    }
    if let Some(minutes) = change.reminder
        && (always || reminder(event) == reminder(before))
    {
        set_reminder(event, minutes);
    }
}

fn deleted(event: &Component) -> impl Iterator<Item = DateTime<Tz>> {
    event.all("EXDATE").flat_map(time::list)
}

/// Where a series that starts at `start` and never ends has its first
/// occurrences, up to `last` if there is one.
fn endless(
    rules: &[Rule],
    frame: &Frame,
    start: DateTime<Tz>,
    last: Option<DateTime<Tz>>,
    most: u16,
) -> Vec<DateTime<Tz>> {
    let mut series = Component::new("VEVENT");
    series.properties = rules
        .iter()
        .map(|rule| Property::new("RRULE", rule.clone().without("UNTIL").text()))
        .collect();
    let start = time::When {
        at: start,
        all_day: false,
    };
    let clock = frame.clock();
    let Some(mut set) = rule_set(&series, &start, &clock) else {
        return Vec::new();
    };
    if let Some(last) = last {
        set = set.before(clock.counted(last + Duration::seconds(1)));
    }
    let found = set.all(most).dates.into_iter();
    found.map(|counted| clock.instant(counted)).collect()
}

/// Moves a series that goes on repeating as it did, and returns where the
/// occurrence in `slot` went.
fn move_series(
    calendar: &mut Component,
    index: usize,
    uid: &str,
    shift: Shift,
    old: &Span,
    slot: Option<DateTime<Tz>>,
) -> Result<DateTime<Tz>, FixedRepeat> {
    let master = &calendar.children[index];
    let lists_periods = master
        .all("RDATE")
        .any(|dates| dates.param("VALUE") == Some("PERIOD"));
    if master.get("EXRULE").is_some() || lists_periods {
        return Err(FixedRepeat);
    }
    let first = shift.apply(old.start.at);
    let rules: Vec<Rule> = master
        .all("RRULE")
        .map(|rule| Rule::parse(&rule.value))
        .collect();
    let clock = shift.old.clock();
    let ends: Vec<Option<DateTime<Tz>>> = rules
        .iter()
        .map(|rule| until_of(rule, old, &clock))
        .collect();
    let mut moved: Vec<Rule> = rules
        .iter()
        .map(|rule| rule.moved(shift.old.wall(old.start.at), shift.new.wall(first)))
        .collect::<Option<_>>()
        .ok_or(FixedRepeat)?;
    let last = calendar
        .events()
        .filter(|event| is_event(event, uid))
        .flat_map(|event| deleted(event).chain(slot_of(event)))
        .chain(ends.iter().flatten().copied())
        .chain(slot)
        .max()
        .unwrap_or(old.start.at);
    let was = endless(&rules, &shift.old, old.start.at, Some(last), MOST_MATCHED);
    let is = endless(&moved, &shift.new, first, None, was.len() as u16);
    let until = match &shift.new {
        Frame::Zone(_) | Frame::Own(..) => Frame::Utc,
        frame => frame.clone(),
    };
    for (rule, end) in moved.iter_mut().zip(ends) {
        let Some(end) = end else { continue };
        let end = was
            .iter()
            .rposition(|slot| *slot <= end)
            .filter(|_| was.len() < usize::from(MOST_MATCHED))
            .and_then(|last| is.get(last).copied())
            .unwrap_or_else(|| shift.apply(end));
        rule.set("UNTIL", until.value(end));
    }
    let slots = Slots {
        matched: was.iter().map(DateTime::timestamp).zip(is).collect(),
        shift,
    };
    let master = &mut calendar.children[index];
    let mut moved = moved.iter();
    for property in &mut master.properties {
        match property.name.as_str() {
            "RRULE" => {
                let rule = moved.next().expect("every rule was moved");
                *property = Property::new("RRULE", rule.text());
            }
            "EXDATE" | "RDATE" => {
                let dates: Vec<_> = time::list(property)
                    .into_iter()
                    .map(|date| slots.of(date))
                    .collect();
                *property = slots.shift.new.list(&property.name, &dates);
            }
            _ => {}
        }
    }
    let length = slots.shift.lasts.unwrap_or(old.length);
    set_times(master, &slots.shift.new, first, length);
    move_changed(calendar, uid, &slots, old);
    Ok(slot.map_or(first, |slot| slots.of(slot)))
}

/// Moves the occurrences that were changed on their own along with the series.
fn move_changed(calendar: &mut Component, uid: &str, slots: &Slots, old: &Span) {
    let shift = &slots.shift;
    for event in calendar
        .children
        .iter_mut()
        .filter(|event| is_event(event, uid))
    {
        let (Some(slot), Some(own)) = (slot_of(event), span(event)) else {
            continue;
        };
        let to = slots.of(slot);
        let frame = match event.get("DTSTART").map(Frame::of) {
            Some(own) if shift.new == shift.old => own,
            _ => shift.new.clone(),
        };
        let start = if own.start.at == slot {
            to
        } else {
            shift.apply(own.start.at)
        };
        let has_own_length = own.start.at != shift.from && own.length != old.length;
        let length = match (shift.lasts, own.length) {
            (None, own) => own,
            (Some(Length::Days(_)), own @ Length::Days(_))
            | (Some(Length::Time(_)), own @ Length::Time(_))
                if has_own_length =>
            {
                own
            }
            (Some(lasts), _) => lasts,
        };
        event.set(shift.new.write("RECURRENCE-ID", to));
        set_times(event, &frame, start, length);
    }
}

/// Makes an event repeat in another way, with the occurrence that was shown
/// where it's asked to be. A series still starts when it did, and occurrences
/// that were deleted or changed on their own keep that where the new rule has
/// them too.
fn repeat_anew(
    calendar: &mut Component,
    index: usize,
    uid: &str,
    shift: Shift,
    old: &Span,
    repeat: Repeat,
) -> DateTime<Tz> {
    let shown = shift.to;
    let wall = shift.new.wall(shown);
    let not_before = if repeats(&calendar.children[index]) {
        shift.new.wall(shift.apply(old.start.at)).date()
    } else {
        wall.date()
    };
    let start = shift
        .new
        .at(first(repeat, wall.date(), not_before).and_time(wall.time()));
    let rule = Rule::simple(repeat).expect("the dialog's repeats have rules");
    let last = calendar
        .events()
        .filter(|event| is_event(event, uid))
        .flat_map(|event| deleted(event).chain(slot_of(event)))
        .max()
        .map_or(shown, |last| shift.apply(last));
    let has: HashSet<i64> = endless(
        std::slice::from_ref(&rule),
        &shift.new,
        start,
        Some(last),
        MOST_MATCHED,
    )
    .iter()
    .map(DateTime::timestamp)
    .collect();
    let still_has = |slot: DateTime<Tz>| has.contains(&shift.apply(slot).timestamp());
    calendar.children.retain(|event| {
        let own = event.get("DTSTART").and_then(time::of).map(|when| when.at);
        !is_event(event, uid)
            || slot_of(event).is_none_or(|slot| {
                let shown_elsewhere = own == Some(shift.from) && slot != shift.from;
                still_has(slot) && !shown_elsewhere
            })
    });
    let master = calendar
        .children
        .iter_mut()
        .find(|event| is_master(event, uid))
        .expect("the series is still there");
    let dates: Vec<_> = deleted(master)
        .filter(|slot| still_has(*slot))
        .map(|slot| shift.apply(slot))
        .filter(|slot| *slot != shown)
        .collect();
    master.remove("EXDATE");
    master.remove("RDATE");
    master.set(Property::new("RRULE", rule.text()));
    if !dates.is_empty() {
        master.properties.push(shift.new.list("EXDATE", &dates));
    }
    set_times(master, &shift.new, start, shift.lasts.unwrap_or(old.length));
    let slots = Slots {
        matched: HashMap::new(),
        shift,
    };
    move_changed(calendar, uid, &slots, old);
    shown
}
