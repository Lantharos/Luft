use chrono::{DateTime, Duration};
use rrule::Tz;

use super::component::Component;
use super::lines::Property;
use super::time::{self, Clock};

/// How far from its event an alarm at a time of its own is still followed.
const FIXED_REACH: Duration = Duration::days(400);

fn alarms(event: &Component) -> impl Iterator<Item = &Component> {
    event.children.iter().filter(|child| child.name == "VALARM")
}

fn all_day(event: &Component) -> bool {
    event
        .get("DTSTART")
        .and_then(time::of)
        .is_some_and(|start| start.all_day)
}

/// Whole minutes before the start, for an alarm set that way. Only an all-day
/// event's can come after it, as that's at midnight.
fn minutes_before(alarm: &Component, all_day: bool) -> Option<i32> {
    let trigger = alarm.get("TRIGGER")?;
    if trigger.param("VALUE") == Some("DATE-TIME") || trigger.param("RELATED") == Some("END") {
        return None;
    }
    let before = -time::duration(&trigger.value)?;
    (before.num_seconds() % 60 == 0 && (all_day || before >= Duration::zero()))
        .then(|| i32::try_from(before.num_minutes()).ok())
        .flatten()
}

/// Minutes before the start of the first alarm set that way: the one reminder
/// people can change. Every other alarm stays as it is.
pub fn reminder(event: &Component) -> Option<i32> {
    let all_day = all_day(event);
    alarms(event).find_map(|alarm| minutes_before(alarm, all_day))
}

pub fn set_reminder(event: &mut Component, minutes: Option<i32>) {
    let all_day = all_day(event);
    let index = event
        .children
        .iter()
        .position(|child| child.name == "VALARM" && minutes_before(child, all_day).is_some());
    match (index, minutes.map(trigger)) {
        (Some(index), Some(trigger)) => event.children[index].set(trigger),
        (Some(index), None) => {
            event.children.remove(index);
        }
        (None, Some(trigger)) => {
            let mut alarm = Component::new("VALARM");
            alarm.properties = vec![
                Property::new("ACTION", "DISPLAY"),
                Property::new("DESCRIPTION", "Reminder"),
                trigger,
            ];
            event.children.push(alarm);
        }
        (None, None) => {}
    }
}

fn trigger(minutes: i32) -> Property {
    Property::new(
        "TRIGGER",
        match minutes {
            0 => "PT0S".to_owned(),
            minutes if minutes < 0 => format!("PT{}M", minutes.unsigned_abs()),
            minutes => format!("-PT{minutes}M"),
        },
    )
}

/// How far the alarms of a file's events are from what they're for, at most, or none
/// without alarms.
pub fn reach(file: &Component) -> Option<Duration> {
    file.events()
        .flat_map(alarms)
        .filter_map(|alarm| alarm.get("TRIGGER"))
        .filter_map(|trigger| {
            if trigger.param("VALUE") == Some("DATE-TIME") {
                Some(FIXED_REACH)
            } else {
                time::duration(&trigger.value).map(|offset| offset.abs())
            }
        })
        .max()
}

/// When an occurrence's alarms go off.
pub fn alerts(event: &Component, start: DateTime<Tz>, end: DateTime<Tz>) -> Vec<DateTime<Tz>> {
    alarms(event)
        .filter_map(|alarm| alarm.get("TRIGGER"))
        .filter_map(|trigger| {
            if trigger.param("VALUE") == Some("DATE-TIME") {
                return time::read(&trigger.value, &Clock::Known(Tz::LOCAL)).map(|when| when.at);
            }
            let offset: Duration = time::duration(&trigger.value)?;
            let anchor = if trigger.param("RELATED") == Some("END") {
                end
            } else {
                start
            };
            Some(anchor + offset)
        })
        .collect()
}
