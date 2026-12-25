use chrono::{DateTime, Duration};
use rrule::Tz;

use super::component::Component;
use super::lines::Property;
use super::time::{self, Clock};

fn alarms(event: &Component) -> impl Iterator<Item = &Component> {
    event.children.iter().filter(|child| child.name == "VALARM")
}

/// Whole minutes before the start, for an alarm set that way.
fn minutes_before(alarm: &Component) -> Option<u32> {
    let trigger = alarm.get("TRIGGER")?;
    if trigger.param("VALUE") == Some("DATE-TIME") || trigger.param("RELATED") == Some("END") {
        return None;
    }
    let before = -time::duration(&trigger.value)?;
    (before.num_seconds() % 60 == 0)
        .then(|| u32::try_from(before.num_minutes()).ok())
        .flatten()
}

/// Minutes before the start of the first alarm set that way: the one reminder
/// people can change. Every other alarm stays as it is.
pub fn reminder(event: &Component) -> Option<u32> {
    alarms(event).find_map(minutes_before)
}

pub fn set_reminder(event: &mut Component, minutes: Option<u32>) {
    let index = event
        .children
        .iter()
        .position(|child| child.name == "VALARM" && minutes_before(child).is_some());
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

fn trigger(minutes: u32) -> Property {
    Property::new(
        "TRIGGER",
        match minutes {
            0 => "PT0S".to_owned(),
            minutes => format!("-PT{minutes}M"),
        },
    )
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
