use anyhow::{Context, Result};
use serde_json::{Map, Value, json};

use super::event::{Event, day_of, known_frame, moment};
use super::recurrence::Recurrence;
use crate::ics::time::{self, Frame};
use crate::ics::{Component, Property, Rule, escaped, new_event, reminder, set_reminder};

/// What the file keeps of where an occurrence came from.
const ID: &str = "X-OUTLOOK-ID";
/// What's taken along as it is when an event is written anew.
const TAKEN_ALONG: [&str; 5] = ["body", "categories", "showAs", "importance", "sensitivity"];

fn event_file(raw: &Value, uid: &str, frame: Option<&Frame>) -> Result<Component> {
    let event: Event =
        serde_json::from_value(raw.clone()).context("Microsoft's answer couldn't be read")?;
    let own = event.frame();
    let frame = frame
        .filter(|frame| (**frame == Frame::Days) == event.is_all_day)
        .unwrap_or(&own);
    let start = event.starts().context("The event has no start")?;
    let end = event.ends().context("The event has no end")?;
    let mut file = new_event(uid);
    file.set(frame.write("DTSTART", start));
    file.set(frame.write("DTEND", end));
    file.set(Property::new("SUMMARY", escaped(event.title())));
    if let Some(place) = event.place() {
        file.set(Property::new("LOCATION", escaped(place)));
    }
    set_reminder(&mut file, event.reminder());
    file.set(Property::new(ID, event.id.as_str()));
    let text = |key: &str| raw[key].as_str().unwrap_or_default();
    if raw["body"]["contentType"] == "text"
        && let Some(body) = raw["body"]["content"].as_str()
        && !body.trim().is_empty()
    {
        file.set(Property::new("DESCRIPTION", escaped(body.trim_end())));
    }
    let categories: Vec<String> = raw["categories"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .map(escaped)
        .collect();
    if !categories.is_empty() {
        file.set(Property::new("CATEGORIES", categories.join(",")));
    }
    if text("showAs") == "free" {
        file.set(Property::new("TRANSP", "TRANSPARENT"));
    }
    match text("sensitivity") {
        "private" | "personal" => file.set(Property::new("CLASS", "PRIVATE")),
        "confidential" => file.set(Property::new("CLASS", "CONFIDENTIAL")),
        _ => {}
    }
    match text("importance") {
        "high" => file.set(Property::new("PRIORITY", "1")),
        "low" => file.set(Property::new("PRIORITY", "9")),
        _ => {}
    }
    Ok(file)
}

fn exceptions(raw: &Value) -> impl Iterator<Item = &Value> {
    raw["exceptionOccurrences"].as_array().into_iter().flatten()
}

/// An event as a calendar file, a series with the occurrences that were
/// changed or deleted on their own.
pub fn file(raw: &Value, uid: &str) -> Result<Component> {
    let event: Event =
        serde_json::from_value(raw.clone()).context("Microsoft's answer couldn't be read")?;
    let mut calendar = Component::new("VCALENDAR");
    calendar.properties.push(Property::new("VERSION", "2.0"));
    let mut master = event_file(raw, uid, None)?;
    if event.recurrence.is_some() {
        let frame = event.frame();
        let rule = event
            .rule()
            .context("Outlook repeats that event in a way that can't be read")?;
        master.set(Property::new("RRULE", rule.text()));
        let deleted: Vec<_> = raw["cancelledOccurrences"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|id| event.slot_on(day_of(id.as_str()?)?))
            .collect();
        if !deleted.is_empty() {
            master.set(frame.list("EXDATE", &deleted));
        }
        for raw in exceptions(raw) {
            let own: Event = serde_json::from_value(raw.clone())
                .context("Microsoft's answer couldn't be read")?;
            let slot = own.slot_day(&frame).and_then(|day| event.slot_on(day));
            let mut changed = event_file(raw, uid, Some(&frame))?;
            changed.set(frame.write(
                "RECURRENCE-ID",
                slot.context("A changed occurrence doesn't say which it is")?,
            ));
            calendar.children.push(changed);
        }
    }
    calendar.children.insert(0, master);
    Ok(calendar)
}

/// Takes out what only Outlook understands.
pub fn forget_ids(file: &mut Component) {
    for event in &mut file.children {
        event.remove(ID);
    }
}

pub fn master(file: &Component) -> Result<&Component> {
    file.events()
        .find(|event| event.get("RECURRENCE-ID").is_none())
        .context("The event is missing from its file")
}

/// What the event dialog shows of an event, as Microsoft writes it.
pub fn shown(event: &Component) -> Map<String, Value> {
    let mut fields = Map::new();
    for (name, key) in [("DTSTART", "start"), ("DTEND", "end")] {
        if let Some(property) = event.get(name)
            && let Some(when) = time::of(property)
        {
            fields.insert(key.to_owned(), moment(&Frame::of(property), when.at));
            fields.insert("isAllDay".to_owned(), json!(when.all_day));
        }
    }
    let text = |name: &str| event.text(name).unwrap_or_default();
    fields.insert("subject".to_owned(), json!(text("SUMMARY")));
    fields.insert(
        "location".to_owned(),
        json!({"displayName": text("LOCATION")}),
    );
    let minutes = reminder(event);
    fields.insert("isReminderOn".to_owned(), json!(minutes.is_some()));
    if let Some(minutes) = minutes {
        fields.insert("reminderMinutesBeforeStart".to_owned(), json!(minutes));
    }
    fields
}

/// The fields `new` has that `old` doesn't have the same.
pub fn differing(old: &Map<String, Value>, new: Map<String, Value>) -> Map<String, Value> {
    let mut changed: Map<String, Value> = new
        .iter()
        .filter(|(key, value)| old.get(*key) != Some(value))
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect();
    if ["start", "end", "isAllDay"]
        .iter()
        .any(|key| changed.contains_key(*key))
    {
        for key in ["start", "end", "isAllDay"] {
            changed.insert(key.to_owned(), new[key].clone());
        }
    }
    changed
}

/// How `event` repeats, or none when Outlook can't repeat an event like that:
/// not by the clock of a zone it doesn't know either.
pub fn recurrence(event: &Component) -> Option<Value> {
    let mut rules = event.all("RRULE");
    let Some(rule) = rules.next() else {
        return Some(Value::Null);
    };
    if rules.next().is_some() || event.get("RDATE").is_some() || event.get("EXRULE").is_some() {
        return None;
    }
    let start = event.get("DTSTART")?;
    let frame = Frame::of(start);
    if matches!(frame, Frame::Own(..)) {
        return None;
    }
    let (frame, zone) = known_frame(&frame);
    let first = frame.wall(time::of(start)?.at).date();
    let recurrence = Recurrence::of(&Rule::parse(&rule.value), first, &frame, zone)?;
    Some(json!(recurrence))
}

/// Who takes part, without what they answered.
fn guests(raw: &Value) -> Vec<Value> {
    raw["attendees"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|guest| json!({"emailAddress": guest["emailAddress"], "type": guest["type"]}))
        .collect()
}

/// What an occurrence has of its own that the event dialog doesn't show.
pub fn own_details(series: &Value, occurrence: &Component) -> Map<String, Value> {
    let Some(raw) = occurrence
        .get(ID)
        .and_then(|id| exceptions(series).find(|raw| raw["id"] == id.value.as_str()))
    else {
        return Map::new();
    };
    let mut details: Map<String, Value> = TAKEN_ALONG
        .iter()
        .filter(|key| !raw[**key].is_null() && raw[**key] != series[**key])
        .map(|key| ((*key).to_owned(), raw[*key].clone()))
        .collect();
    if guests(raw) != guests(series) {
        details.insert("attendees".to_owned(), guests(raw).into());
    }
    details
}

/// What the event dialog doesn't show of an event that's written anew.
pub fn details(raw: &Value) -> Map<String, Value> {
    TAKEN_ALONG
        .iter()
        .filter(|key| !raw[**key].is_null())
        .map(|key| ((*key).to_owned(), raw[*key].clone()))
        .collect()
}

/// The same of an event from another calendar's file.
pub fn details_of(event: &Component) -> Map<String, Value> {
    let mut details = Map::new();
    let mut body = event.text("DESCRIPTION").unwrap_or_default();
    for name in ["URL", "X-GOOGLE-CONFERENCE"] {
        if let Some(link) = event.text(name)
            && !body.contains(&link)
        {
            body = format!("{body}\n\n{link}").trim_start().to_owned();
        }
    }
    if !body.is_empty() {
        details.insert(
            "body".to_owned(),
            json!({"contentType": "text", "content": body}),
        );
    }
    let categories: Vec<String> = event
        .all("CATEGORIES")
        .flat_map(|listed| listed.value.split(','))
        .map(|name| Property::new("CATEGORIES", name).text())
        .collect();
    if !categories.is_empty() {
        details.insert("categories".to_owned(), json!(categories));
    }
    if event.text("TRANSP").as_deref() == Some("TRANSPARENT") {
        details.insert("showAs".to_owned(), json!("free"));
    }
    match event.text("CLASS").as_deref() {
        Some("PRIVATE") => details.insert("sensitivity".to_owned(), json!("private")),
        Some("CONFIDENTIAL") => details.insert("sensitivity".to_owned(), json!("confidential")),
        _ => None,
    };
    match event
        .text("PRIORITY")
        .and_then(|priority| priority.parse().ok())
    {
        Some(1..=4) => details.insert("importance".to_owned(), json!("high")),
        Some(6..=9) => details.insert("importance".to_owned(), json!("low")),
        _ => None,
    };
    details
}
