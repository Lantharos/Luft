use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, MutexGuard};

use chrono::{DateTime, Datelike, NaiveDate, NaiveDateTime, Utc, Weekday};
use percent_encoding::percent_decode_str;
use serde_json::{Map, Value, json};
use url::Url;

use super::{Answer, Request, serve};
use crate::ics::time;

const CALENDAR: &str = "main=";
const WALL: &str = "%Y-%m-%dT%H:%M:%S";
/// The properties Microsoft documents that Luft has a use for. It answers a
/// request for any other with an error.
const FIELDS: [&str; 27] = [
    "attendees",
    "body",
    "cancelledOccurrences",
    "categories",
    "end",
    "exceptionOccurrences",
    "hasAttachments",
    "id",
    "importance",
    "isAllDay",
    "isCancelled",
    "isOnlineMeeting",
    "isOrganizer",
    "isReminderOn",
    "location",
    "occurrenceId",
    "onlineMeeting",
    "originalStart",
    "originalStartTimeZone",
    "recurrence",
    "reminderMinutesBeforeStart",
    "sensitivity",
    "seriesMasterId",
    "showAs",
    "start",
    "subject",
    "type",
];
/// More than any test looks at.
const MOST_WEEKS: u64 = 60;

type Meanwhile = Box<dyn FnOnce(&mut Mailbox) + Send>;

/// What the stand-in holds. Like Outlook it works out the occurrences of a
/// series itself, and forgets changed and deleted ones when the series moves.
/// It only knows series that repeat every week.
#[derive(Default)]
pub struct Mailbox {
    pub events: BTreeMap<String, Value>,
    /// Changed occurrences by their id.
    pub exceptions: BTreeMap<String, Value>,
    pub deleted: Vec<String>,
    /// Every change that arrived: the method, the event and what was sent.
    pub changes: Vec<(String, String, Value)>,
    /// What someone else does right before the next change arrives.
    pub meanwhile: Option<Meanwhile>,
    /// The error code to answer the next change with.
    pub refuses_with: Option<(u16, &'static str)>,
    version: u32,
}

fn wall(value: &Value) -> NaiveDateTime {
    let text = value["dateTime"].as_str().unwrap();
    NaiveDateTime::parse_from_str(text.split('.').next().unwrap(), WALL).unwrap()
}

fn in_utc(value: &Value) -> DateTime<Utc> {
    let zone = value["timeZone"].as_str().unwrap();
    time::at_wall(time::zone(zone), wall(value)).with_timezone(&Utc)
}

fn moment(at: DateTime<Utc>) -> Value {
    json!({"dateTime": format!("{}.0000000", at.format(WALL)), "timeZone": "UTC"})
}

fn merge(event: &mut Value, changes: Map<String, Value>) {
    for (key, value) in changes {
        event[key] = value;
    }
}

fn weekday(name: &Value) -> Weekday {
    name.as_str().unwrap().parse().unwrap()
}

impl Mailbox {
    /// Puts an event in as if someone made it in Outlook.
    pub fn write(&mut self, id: &str, changes: Value) {
        self.version += 1;
        let mut event = self.events.remove(id).unwrap_or_else(|| {
            json!({
                "id": id,
                "type": "singleInstance",
                "isOrganizer": true,
                "attendees": [],
                "hasAttachments": false,
                "isOnlineMeeting": false,
                "body": {"contentType": "html", "content": "<p>Bring news</p>"},
                "categories": ["Team"],
                "showAs": "busy",
                "importance": "normal",
                "sensitivity": "normal",
            })
        });
        let Value::Object(changes) = changes else {
            panic!("an event is an object")
        };
        if let Some(start) = changes.get("start") {
            event["originalStartTimeZone"] = start["timeZone"].clone();
        }
        merge(&mut event, changes);
        event["type"] = json!(if event["recurrence"].is_object() {
            "seriesMaster"
        } else {
            "singleInstance"
        });
        event["@odata.etag"] = json!(format!("W/\"{}\"", self.version));
        self.events.insert(id.to_owned(), event);
    }

    fn slots(&self, series: &Value) -> Vec<NaiveDate> {
        let recurrence = &series["recurrence"];
        let start = recurrence["range"]["startDate"].as_str().unwrap();
        let start: NaiveDate = start.parse().unwrap();
        let days: Vec<Weekday> = recurrence["pattern"]["daysOfWeek"]
            .as_array()
            .unwrap()
            .iter()
            .map(weekday)
            .collect();
        let interval = recurrence["pattern"]["interval"].as_i64().unwrap();
        let week = |day: NaiveDate| (day - start.week(Weekday::Mon).first_day()).num_days() / 7;
        let end = recurrence["range"]["endDate"]
            .as_str()
            .filter(|_| recurrence["range"]["type"] == "endDate")
            .map(|end| end.parse::<NaiveDate>().unwrap());
        let count = recurrence["range"]["numberOfOccurrences"]
            .as_u64()
            .filter(|_| recurrence["range"]["type"] == "numbered");
        start
            .iter_days()
            .take(MOST_WEEKS as usize * 7)
            .filter(|day| days.contains(&day.weekday()) && week(*day) % interval == 0)
            .take_while(|day| end.is_none_or(|end| *day <= end))
            .take(count.unwrap_or(u64::MAX) as usize)
            .collect()
    }

    /// Every occurrence of a series that wasn't deleted, as it is now.
    fn occurrences(&self, id: &str) -> Vec<Value> {
        let series = &self.events[id];
        let (start, end) = (wall(&series["start"]), wall(&series["end"]));
        self.slots(series)
            .into_iter()
            .filter_map(|day| {
                let own = format!("{id}.{day}");
                if self.deleted.contains(&own) {
                    return None;
                }
                if let Some(changed) = self.exceptions.get(&own) {
                    return Some(changed.clone());
                }
                let zone = &series["start"]["timeZone"];
                let on = |at: NaiveDateTime| {
                    let day = day + (at.date() - start.date());
                    in_utc(&json!({"dateTime": day.and_time(at.time()).format(WALL).to_string(), "timeZone": zone}))
                };
                let mut occurrence = series.clone();
                occurrence["id"] = json!(own);
                occurrence["type"] = json!("occurrence");
                occurrence["seriesMasterId"] = json!(id);
                occurrence["originalStart"] = json!(on(start).to_rfc3339());
                occurrence["start"] = moment(on(start));
                occurrence["end"] = moment(on(end));
                occurrence["recurrence"] = Value::Null;
                Some(occurrence)
            })
            .collect()
    }

    fn series_of(id: &str) -> Option<&str> {
        id.rsplit_once('.').map(|(series, _)| series)
    }

    fn find(&self, id: &str) -> Option<Value> {
        if let Some(event) = self.events.get(id) {
            let mut event = event.clone();
            event["start"] = moment(in_utc(&event["start"]));
            event["end"] = moment(in_utc(&event["end"]));
            if event["type"] == "seriesMaster" {
                event["cancelledOccurrences"] = self
                    .deleted
                    .iter()
                    .filter(|own| Self::series_of(own) == Some(id))
                    .map(|own| format!("OID.{own}"))
                    .collect();
                event["exceptionOccurrences"] = self
                    .exceptions
                    .iter()
                    .filter(|(own, _)| Self::series_of(own) == Some(id))
                    .map(|(own, exception)| {
                        json!({
                            "id": own,
                            "Subject": exception["subject"],
                            "occurrenceId": format!("OID.{own}"),
                            "start": exception["start"],
                            "end": exception["end"],
                        })
                    })
                    .collect();
            }
            return Some(event);
        }
        let series = Self::series_of(id).filter(|series| self.events.contains_key(*series))?;
        self.occurrences(series)
            .into_iter()
            .find(|occurrence| occurrence["id"] == id)
    }

    pub fn in_view(&self, from: DateTime<Utc>, to: DateTime<Utc>) -> Vec<Value> {
        self.events
            .iter()
            .flat_map(|(id, event)| {
                if event["type"] == "seriesMaster" {
                    self.occurrences(id)
                } else {
                    vec![self.find(id).unwrap()]
                }
            })
            .filter(|event| in_utc(&event["end"]) > from && in_utc(&event["start"]) < to)
            .collect()
    }

    fn change(&mut self, request: &Request, id: &str) -> Answer {
        if let Some(meanwhile) = self.meanwhile.take() {
            meanwhile(self);
        }
        let sent: Value = serde_json::from_str(&request.body).unwrap_or_default();
        self.changes
            .push((request.method.clone(), id.to_owned(), sent.clone()));
        if let Some((status, code)) = self.refuses_with.take() {
            return Answer::with(status, json!({"error": {"code": code}}).to_string());
        }
        if request.method == "POST" {
            let id = format!("new{}=", self.events.len());
            self.write(&id, sent);
            return Answer::with(201, self.find(&id).unwrap().to_string());
        }
        let Some(now) = self.find(id) else {
            return Answer::status(404);
        };
        if let Some(expected) = request.headers.get("if-match")
            && now["@odata.etag"] != expected.as_str()
        {
            return Answer::status(412);
        }
        let is_whole = self.events.contains_key(id);
        if request.method == "DELETE" {
            if is_whole {
                self.events.remove(id);
            } else {
                self.exceptions.remove(id);
                self.deleted.push(id.to_owned());
            }
            return Answer::status(204);
        }
        if is_whole {
            if sent.get("start").is_some() || sent.get("recurrence").is_some() {
                self.exceptions
                    .retain(|own, _| Self::series_of(own) != Some(id));
                self.deleted.retain(|own| Self::series_of(own) != Some(id));
            }
            self.write(id, sent);
        } else {
            let mut changed = now;
            let Value::Object(sent) = sent else {
                return Answer::status(400);
            };
            merge(&mut changed, sent);
            changed["type"] = json!("exception");
            changed["start"] = moment(in_utc(&changed["start"]));
            changed["end"] = moment(in_utc(&changed["end"]));
            self.version += 1;
            changed["@odata.etag"] = json!(format!("W/\"{}\"", self.version));
            self.exceptions.insert(id.to_owned(), changed);
        }
        Answer::with(200, self.find(id).unwrap().to_string())
    }

    fn answer(&mut self, request: &Request) -> Answer {
        let path = percent_decode_str(&request.path).decode_utf8().unwrap();
        let within = || {
            let at = |key: &str| request.query[key].parse::<DateTime<Utc>>().unwrap();
            (at("startDateTime"), at("endDateTime"))
        };
        let asked = request.query.get("$select").map_or("", String::as_str);
        if (path.contains("/events") || path.ends_with("/calendarView"))
            && !asked.is_empty()
            && asked.split(',').any(|field| !FIELDS.contains(&field))
        {
            return Answer::status(400);
        }
        let calendar = json!({"id": CALENDAR, "name": "Calendar", "canEdit": true});
        let parts: Vec<&str> = path
            .trim_start_matches("/me/calendars")
            .split('/')
            .skip(1)
            .collect();
        match (request.method.as_str(), parts.as_slice()) {
            ("GET", []) => Answer::with(200, json!({"value": [calendar]}).to_string()),
            ("GET", [_]) => Answer::with(200, calendar.to_string()),
            ("GET", [_, "calendarView"]) => {
                let (from, to) = within();
                Answer::with(200, json!({"value": self.in_view(from, to)}).to_string())
            }
            ("GET", [_, "events", id, "instances"]) => {
                let (from, to) = within();
                let value: Vec<Value> = self
                    .occurrences(id)
                    .into_iter()
                    .filter(|event| in_utc(&event["end"]) > from && in_utc(&event["start"]) < to)
                    .collect();
                Answer::with(200, json!({"value": value}).to_string())
            }
            ("GET", [_, "events", id]) => match self.find(id) {
                Some(mut event) => {
                    let as_text = request.headers["prefer"].contains("body-content-type=\"text\"");
                    if as_text {
                        event["body"] = json!({"contentType": "text", "content": "Bring news\r\n"});
                    }
                    Answer::with(200, event.to_string())
                }
                None => Answer::status(404),
            },
            (_, [_, "events"]) => self.change(request, ""),
            (_, [_, "events", id]) => self.change(request, id),
            _ => Answer::status(400),
        }
    }
}

/// Microsoft's Graph on this computer, with one calendar.
#[derive(Clone)]
pub struct Outlook {
    pub address: Url,
    mailbox: Arc<Mutex<Mailbox>>,
}

impl Outlook {
    pub fn start() -> Self {
        let mailbox = Arc::new(Mutex::new(Mailbox::default()));
        let own = mailbox.clone();
        let address = serve(move |request| own.lock().unwrap().answer(&request));
        Self { address, mailbox }
    }

    pub fn mailbox(&self) -> MutexGuard<'_, Mailbox> {
        self.mailbox.lock().unwrap()
    }
}
