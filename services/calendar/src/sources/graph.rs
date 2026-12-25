use anyhow::{Context, Result};
use chrono::{DateTime, NaiveDateTime, Utc};
use luft_calendar::types::NewEvent;
use rrule::Tz;
use serde::Deserialize;
use serde::de::IgnoredAny;
use serde_json::{Value, json};
use url::Url;

use super::http::{Auth, send};
use crate::ics::time;
use crate::store::{Data, Instance, Object, Objects};

const GRAPH: &str = "https://graph.microsoft.com/v1.0";
const IN_UTC: (&str, &str) = ("Prefer", "outlook.timezone=\"UTC\"");
const PAGES: (&str, &str) = ("Prefer", "odata.maxpagesize=250");
const JSON: (&str, &str) = ("Content-Type", "application/json");
const FOLLOWED_FOR: chrono::Duration = chrono::Duration::days(7);
const FIELDS: &str = "id,subject,start,end,isAllDay,location,onlineMeeting,isReminderOn,reminderMinutesBeforeStart,isCancelled";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Calendar {
    id: String,
    name: String,
    #[serde(default)]
    hex_color: String,
    #[serde(default)]
    can_edit: bool,
}

#[derive(Deserialize)]
struct Page<T> {
    value: Vec<T>,
    #[serde(rename = "@odata.nextLink")]
    next: Option<String>,
}

#[derive(Deserialize)]
struct Round {
    value: Vec<IgnoredAny>,
    #[serde(rename = "@odata.nextLink")]
    next: Option<String>,
    #[serde(rename = "@odata.deltaLink")]
    link: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Moment {
    date_time: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Place {
    display_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Meeting {
    join_url: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Event {
    id: String,
    subject: Option<String>,
    start: Moment,
    end: Moment,
    #[serde(default)]
    is_all_day: bool,
    location: Option<Place>,
    online_meeting: Option<Meeting>,
    #[serde(default)]
    is_reminder_on: bool,
    #[serde(default)]
    reminder_minutes_before_start: i64,
    #[serde(default)]
    is_cancelled: bool,
}

/// A calendar in someone's Outlook.
pub struct Offered {
    pub id: String,
    pub title: String,
    pub color: Option<String>,
    pub writable: bool,
}

fn pages<T: for<'de> Deserialize<'de>>(first: Url, auth: &Auth, doing: &str) -> Result<Vec<T>> {
    let mut all = Vec::new();
    let mut next = Some(first);
    while let Some(url) = next {
        let answer = send("GET", &url, auth, &[IN_UTC], None)?.successful(doing)?;
        let page: Page<T> =
            serde_json::from_str(&answer.body).context("Microsoft's answer couldn't be read")?;
        all.extend(page.value);
        next = page.next.map(|next| Url::parse(&next)).transpose()?;
    }
    Ok(all)
}

pub fn calendars(auth: &Auth) -> Result<Vec<Offered>> {
    let url = Url::parse(&format!(
        "{GRAPH}/me/calendars?$select=id,name,hexColor,canEdit"
    ))?;
    Ok(pages::<Calendar>(url, auth, "looking for calendars")?
        .into_iter()
        .map(|calendar| Offered {
            id: calendar.id,
            title: calendar.name,
            color: Some(calendar.hex_color).filter(|color| !color.is_empty()),
            writable: calendar.can_edit,
        })
        .collect())
}

fn utc(moment: &Moment) -> Option<DateTime<Utc>> {
    let wall = moment.date_time.split('.').next()?;
    Some(
        NaiveDateTime::parse_from_str(wall, "%Y-%m-%dT%H:%M:%S")
            .ok()?
            .and_utc(),
    )
}

fn instant(event: &Event, moment: &Moment) -> Option<i64> {
    let at = utc(moment)?;
    Some(if event.is_all_day {
        time::midnight(at.date_naive()).timestamp_millis()
    } else {
        at.timestamp_millis()
    })
}

fn object(event: Event) -> Option<Object> {
    if event.is_cancelled {
        return None;
    }
    let start = instant(&event, &event.start)?;
    let instance = Instance {
        title: event.subject.clone().unwrap_or_default(),
        start,
        end: instant(&event, &event.end)?,
        all_day: event.is_all_day,
        location: event
            .location
            .as_ref()
            .and_then(|place| place.display_name.clone())
            .filter(|place| !place.is_empty()),
        join_url: event
            .online_meeting
            .as_ref()
            .and_then(|meeting| meeting.join_url.clone()),
        alerts: if event.is_reminder_on {
            vec![start - event.reminder_minutes_before_start * 60_000]
        } else {
            Vec::new()
        },
    };
    Some(Object::new(event.id, None, Data::Instance(instance)))
}

fn view(calendar: &str, call: &str, from: DateTime<Utc>, to: DateTime<Utc>) -> Result<Url> {
    let mut url = Url::parse(&format!("{GRAPH}/me/calendars/{calendar}/{call}"))?;
    url.query_pairs_mut()
        .append_pair("startDateTime", &from.to_rfc3339())
        .append_pair("endDateTime", &to.to_rfc3339());
    Ok(url)
}

/// What changed in a calendar since a link was made, and the link for the next time. There's nothing
/// when Microsoft forgot the link or can't follow the calendar.
fn changes(first: Url, auth: &Auth) -> Result<Option<(bool, String)>> {
    let mut url = first;
    let mut changed = false;
    loop {
        let answer = send("GET", &url, auth, &[PAGES], None)?;
        if matches!(answer.status, 400 | 404 | 405 | 410 | 501) {
            return Ok(None);
        }
        let answer = answer.successful("looking for changed events")?;
        let round: Round =
            serde_json::from_str(&answer.body).context("Microsoft's answer couldn't be read")?;
        changed |= !round.value.is_empty();
        match (round.next, round.link) {
            (Some(next), _) => url = Url::parse(&next)?,
            (None, link) => return Ok(link.map(|link| (changed, link))),
        }
    }
}

/// Every occurrence from `from` to `to` in one of someone's Outlook calendars, as Microsoft works them out,
/// or nothing if they're the ones already known.
pub fn sync(
    auth: &Auth,
    calendar: &str,
    cached: &Objects,
    now: DateTime<Utc>,
    from: DateTime<Utc>,
    to: DateTime<Utc>,
) -> Result<Option<Objects>> {
    let followed = match (&cached.tag, cached.until) {
        (Some(link), Some(until)) if now.timestamp_millis() < until => {
            changes(Url::parse(link)?, auth)?.map(|(changed, link)| (changed, link, until))
        }
        _ => None,
    };
    let (tag, until) = match followed {
        Some((false, ..)) => return Ok(None),
        Some((true, link, until)) => (Some(link), Some(until)),
        None => match changes(view(calendar, "calendarView/delta", from, to)?, auth)? {
            Some((_, link)) => (Some(link), Some((now + FOLLOWED_FOR).timestamp_millis())),
            None => (None, None),
        },
    };
    let mut url = view(calendar, "calendarView", from, to)?;
    url.query_pairs_mut()
        .append_pair("$top", "250")
        .append_pair("$select", FIELDS);
    let events = pages::<Event>(url, auth, "reading events")?;
    let mut objects: Vec<Object> = events.into_iter().filter_map(object).collect();
    objects.sort_unstable_by(|one, other| one.href.cmp(&other.href));
    if tag.is_none() && cached.tag.is_none() && cached.holds_the_same(&objects) {
        return Ok(None);
    }
    Ok(Some(Objects {
        tag,
        until,
        objects,
    }))
}

fn moment(milliseconds: i64, all_day: bool) -> Value {
    let at = time::instant(milliseconds);
    let wall = if all_day {
        format!(
            "{}T00:00:00",
            at.with_timezone(&Tz::LOCAL).format("%Y-%m-%d")
        )
    } else {
        at.with_timezone(&Utc)
            .format("%Y-%m-%dT%H:%M:%S")
            .to_string()
    };
    json!({"dateTime": wall, "timeZone": "UTC"})
}

fn body(new: &NewEvent) -> String {
    let mut body = json!({
        "subject": new.title,
        "start": moment(new.start, new.all_day),
        "end": moment(new.end, new.all_day),
        "isAllDay": new.all_day,
        "location": {"displayName": new.location.clone().unwrap_or_default()},
    });
    if let Some(minutes) = new.alert {
        body["isReminderOn"] = json!(true);
        body["reminderMinutesBeforeStart"] = json!(minutes);
    }
    body.to_string()
}

#[derive(Deserialize)]
struct Created {
    id: String,
}

/// Adds an event and returns Microsoft's id for it.
pub fn create(auth: &Auth, calendar: &str, new: &NewEvent) -> Result<String> {
    let url = Url::parse(&format!("{GRAPH}/me/calendars/{calendar}/events"))?;
    let answer =
        send("POST", &url, auth, &[JSON], Some(&body(new)))?.successful("saving the event")?;
    let created: Created =
        serde_json::from_str(&answer.body).context("Microsoft's answer couldn't be read")?;
    Ok(created.id)
}

fn event_url(event: &str) -> Result<Url> {
    let mut url = Url::parse(&format!("{GRAPH}/me/events"))?;
    url.path_segments_mut()
        .map_err(|()| anyhow::anyhow!("Microsoft's address can't hold an event"))?
        .push(event);
    Ok(url)
}

pub fn update(auth: &Auth, event: &str, new: &NewEvent) -> Result<()> {
    let url = event_url(event)?;
    send("PATCH", &url, auth, &[JSON], Some(&body(new)))?.successful("saving the event")?;
    Ok(())
}

pub fn delete(auth: &Auth, event: &str) -> Result<()> {
    let url = event_url(event)?;
    send("DELETE", &url, auth, &[], None)?.successful("removing the event")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;
    use std::thread;

    use super::*;

    fn answering(answers: Vec<(u16, String)>, listener: TcpListener) {
        thread::spawn(move || {
            for (status, body) in answers {
                let (mut stream, _) = listener.accept().unwrap();
                for line in BufReader::new(&stream).lines() {
                    if line.unwrap().is_empty() {
                        break;
                    }
                }
                write!(
                    stream,
                    "HTTP/1.1 {status} Answer\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                )
                .unwrap();
            }
        });
    }

    fn asked(answers: impl FnOnce(&str) -> Vec<(u16, String)>) -> Option<(bool, String)> {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let server = format!("http://{}", listener.local_addr().unwrap());
        answering(answers(&server), listener);
        changes(Url::parse(&server).unwrap(), &Auth::None).unwrap()
    }

    #[test]
    fn follows_a_calendar_to_its_newest_link() {
        let quiet = asked(|_| {
            vec![(
                200,
                json!({"value": [], "@odata.deltaLink": "later"}).to_string(),
            )]
        });
        assert_eq!(quiet, Some((false, "later".to_owned())));

        let changed = asked(|server| {
            let first = json!({"value": [{"id": "a", "@removed": {"reason": "deleted"}}], "@odata.nextLink": server});
            let last = json!({"value": [], "@odata.deltaLink": "later"});
            vec![(200, first.to_string()), (200, last.to_string())]
        });
        assert_eq!(changed, Some((true, "later".to_owned())));

        assert_eq!(asked(|_| vec![(410, "{}".to_owned())]), None);
    }
}
