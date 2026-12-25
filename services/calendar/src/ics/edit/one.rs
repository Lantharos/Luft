use chrono::{DateTime, Duration};
use luft_calendar::types::EventDraft;
use rrule::Tz;

use super::super::alarm::set_reminder;
use super::super::component::Component;
use super::super::expand::{Length, occurrences, slot_of, span};
use super::super::time::{self, Frame};
use super::{Change, is_event, is_master, repeats, set_text, set_times, touch};

const OF_THE_SERIES: [&str; 4] = ["RRULE", "RDATE", "EXDATE", "EXRULE"];

/// The frame an event's times go on being written in, unless it starts or stops
/// lasting all day.
pub fn frame_after(old: &Frame, all_day: bool) -> Frame {
    match (all_day, old) {
        (true, _) => Frame::Days,
        (false, Frame::Days) => Frame::here(),
        (false, old) => old.clone(),
    }
}

/// The event itself, or its changed occurrence in `slot`, which is written out
/// first when it's still like the rest.
fn own(calendar: &mut Component, uid: &str, slot: Option<DateTime<Tz>>) -> Option<usize> {
    let changed = calendar
        .children
        .iter()
        .position(|event| is_event(event, uid) && slot.is_some() && slot_of(event) == slot);
    let master = || {
        calendar
            .children
            .iter()
            .position(|event| is_master(event, uid))
    };
    let index = changed.or_else(master)?;
    let Some(slot) = slot.filter(|_| changed.is_none() && repeats(&calendar.children[index]))
    else {
        return Some(index);
    };
    let mut occurrence = calendar.children[index].clone();
    let frame = Frame::of(occurrence.get("DTSTART")?);
    let length = span(&occurrence)?.length;
    for name in OF_THE_SERIES {
        occurrence.remove(name);
    }
    occurrence.set(frame.write("RECURRENCE-ID", slot));
    set_times(&mut occurrence, &frame, slot, length);
    calendar.children.push(occurrence);
    Some(calendar.children.len() - 1)
}

/// Changes one event, or one occurrence of a repeating one on its own. Returns
/// false when it isn't there.
pub fn change_one(
    calendar: &mut Component,
    uid: &str,
    slot: Option<DateTime<Tz>>,
    change: &Change,
    new: &EventDraft,
) -> bool {
    let Some(index) = own(calendar, uid, slot) else {
        return false;
    };
    let event = &mut calendar.children[index];
    if change.times {
        let old = event.get("DTSTART").map_or(Frame::Floating, Frame::of);
        let (start, end) = (time::instant(new.start), time::instant(new.end));
        set_times(
            event,
            &frame_after(&old, new.all_day),
            start,
            Length::between(start, end, new.all_day),
        );
    }
    if let Some(title) = &change.title {
        set_text(event, "SUMMARY", Some(title));
    }
    if let Some(location) = &change.location {
        set_text(event, "LOCATION", location.as_deref());
    }
    if let Some(reminder) = change.reminder {
        set_reminder(event, reminder);
    }
    if !change.only_reminder() {
        touch(event);
    }
    super::define_zones(calendar);
    true
}

/// Leaves one occurrence out of a repeating event. Returns whether anything of
/// the event is left.
pub fn exclude(calendar: &mut Component, uid: &str, slot: DateTime<Tz>) -> bool {
    calendar
        .children
        .retain(|event| !(is_event(event, uid) && slot_of(event) == Some(slot)));
    if let Some(master) = calendar
        .children
        .iter_mut()
        .find(|event| is_master(event, uid))
    {
        let frame = master.get("DTSTART").map_or(Frame::Floating, Frame::of);
        master.properties.push(frame.write("EXDATE", slot));
        touch(master);
    }
    let ever = Duration::days(366 * 200);
    let first = calendar
        .events()
        .filter_map(|event| event.get("DTSTART").and_then(time::of))
        .map(|start| start.at)
        .min();
    first.is_some_and(|first| !occurrences(calendar, first, first + ever).is_empty())
}

/// One occurrence of a repeating event as a file of its own, no longer part of
/// the series.
pub fn detach(calendar: &Component, uid: &str, slot: DateTime<Tz>) -> Option<Component> {
    let mut detached = calendar.clone();
    let index = own(&mut detached, uid, Some(slot))?;
    let mut event = detached.children.swap_remove(index);
    event.remove("RECURRENCE-ID");
    detached.children.retain(|child| child.name != "VEVENT");
    detached.children.push(event);
    Some(detached)
}
