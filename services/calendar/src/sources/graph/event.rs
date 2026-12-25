use chrono::{DateTime, Duration, NaiveDate, NaiveDateTime, NaiveTime, Utc};
use luft_calendar::types::Repeat;
use rrule::Tz;
use serde::Deserialize;
use serde_json::{Value, json};

use super::recurrence::Recurrence;
use crate::ics::time::{self, Frame, zones};
use crate::ics::{self, Rule};
use crate::store::{Data, Instance, Object};

pub const FIELDS: &str = "id,type,seriesMasterId,subject,start,end,isAllDay,location,onlineMeeting,isReminderOn,reminderMinutesBeforeStart,isCancelled,isOrganizer,originalStart,originalStartTimeZone,recurrence";
const WALL: &str = "%Y-%m-%dT%H:%M:%S";

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Moment {
    date_time: String,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Place {
    display_name: Option<String>,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Meeting {
    join_url: Option<String>,
}

/// An event, an occurrence of one or a whole series, its times in UTC.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    pub id: String,
    #[serde(rename = "@odata.etag")]
    pub etag: Option<String>,
    #[serde(rename = "type")]
    kind: Option<String>,
    pub series_master_id: Option<String>,
    subject: Option<String>,
    start: Moment,
    end: Moment,
    #[serde(default)]
    pub is_all_day: bool,
    location: Option<Place>,
    online_meeting: Option<Meeting>,
    #[serde(default)]
    is_reminder_on: bool,
    #[serde(default)]
    reminder_minutes_before_start: i64,
    #[serde(default)]
    pub is_cancelled: bool,
    is_organizer: Option<bool>,
    original_start: Option<DateTime<Utc>>,
    original_start_time_zone: Option<String>,
    occurrence_id: Option<String>,
    pub recurrence: Option<Value>,
}

/// A frame Microsoft has a name for the zone of, and that name.
pub fn known_frame(frame: &Frame) -> (Frame, &'static str) {
    match frame {
        Frame::Zone(tzid) => time::name(tzid)
            .and_then(zones::windows)
            .map_or((Frame::Utc, "UTC"), |name| (frame.clone(), name)),
        Frame::Own(..) => (Frame::Utc, "UTC"),
        Frame::Floating => known_frame(&Frame::here()),
        Frame::Days | Frame::Utc => (frame.clone(), "UTC"),
    }
}

pub fn moment(frame: &Frame, at: DateTime<Tz>) -> Value {
    let (frame, zone) = known_frame(frame);
    let mut wall = frame.wall(at);
    if frame == Frame::Days {
        wall = wall.date().and_time(NaiveTime::MIN);
    }
    json!({"dateTime": wall.format(WALL).to_string(), "timeZone": zone})
}

/// The day at the end of an `occurrenceId` such as `OID.AAMk=.2026-04-30`.
pub fn day_of(occurrence: &str) -> Option<NaiveDate> {
    occurrence.rsplit('.').next()?.parse().ok()
}

impl Event {
    pub fn is_series(&self) -> bool {
        self.kind.as_deref() == Some("seriesMaster")
    }

    pub fn title(&self) -> &str {
        self.subject.as_deref().unwrap_or_default()
    }

    pub fn place(&self) -> Option<&str> {
        self.location
            .as_ref()?
            .display_name
            .as_deref()
            .filter(|place| !place.is_empty())
    }

    pub fn reminder(&self) -> Option<u32> {
        self.is_reminder_on
            .then(|| u32::try_from(self.reminder_minutes_before_start).ok())
            .flatten()
    }

    fn at(&self, moment: &Moment) -> Option<DateTime<Tz>> {
        let wall = moment.date_time.split('.').next()?;
        let wall = NaiveDateTime::parse_from_str(wall, WALL).ok()?;
        Some(if self.is_all_day {
            time::midnight(wall.date())
        } else {
            wall.and_utc().with_timezone(&Tz::UTC)
        })
    }

    pub fn starts(&self) -> Option<DateTime<Tz>> {
        self.at(&self.start)
    }

    pub fn ends(&self) -> Option<DateTime<Tz>> {
        self.at(&self.end)
    }

    /// The clock the event goes by.
    pub fn frame(&self) -> Frame {
        if self.is_all_day {
            return Frame::Days;
        }
        let zone = self.original_start_time_zone.as_deref();
        match zone.and_then(time::name) {
            Some("UTC" | "Etc/UTC") => Frame::Utc,
            Some(name) => Frame::Zone(name.to_owned()),
            None => Frame::here(),
        }
    }

    pub fn recurrence(&self) -> Option<Recurrence> {
        serde_json::from_value(self.recurrence.clone()?).ok()
    }

    pub fn rule(&self) -> Option<Rule> {
        self.recurrence()?.rule(&self.frame())
    }

    pub fn repeat(&self) -> Repeat {
        if self.recurrence.is_none() {
            return Repeat::Never;
        }
        self.recurrence()
            .and_then(|recurrence| Some(self.rule()?.repeat(recurrence.starts())))
            .unwrap_or(Repeat::Custom)
    }

    /// The day of its series an occurrence is for, wherever it was moved. An
    /// all-day one's original start is midnight somewhere on Earth.
    pub fn slot_day(&self, series: &Frame) -> Option<NaiveDate> {
        if let Some(day) = self.occurrence_id.as_deref().and_then(day_of) {
            return Some(day);
        }
        let original = self.original_start?;
        Some(if *series == Frame::Days {
            (original + Duration::hours(12)).date_naive()
        } else {
            series.wall(original.with_timezone(&Tz::UTC)).date()
        })
    }

    /// The instant of its series an occurrence on `day` is for.
    pub fn slot_on(&self, day: NaiveDate) -> Option<DateTime<Tz>> {
        let frame = self.frame();
        Some(frame.at(day.and_time(frame.wall(self.starts()?).time())))
    }

    /// What's kept of it, for an event that repeats as `repeat`.
    pub fn object(&self, repeat: Repeat) -> Option<Object> {
        if self.is_cancelled {
            return None;
        }
        let location = self.place().map(str::to_owned);
        let instance = Instance {
            title: self.title().to_owned(),
            start: self.starts()?.timestamp_millis(),
            end: self.ends()?.timestamp_millis(),
            all_day: self.is_all_day,
            join_url: self
                .online_meeting
                .as_ref()
                .and_then(|meeting| meeting.join_url.clone())
                .or_else(|| ics::in_location(location.as_deref()?)),
            location,
            reminder: self.reminder(),
            repeat,
            series: self.series_master_id.clone(),
            invited: self.is_organizer == Some(false),
        };
        Some(Object::new(
            self.id.clone(),
            self.etag.clone(),
            Data::Instance(instance),
        ))
    }
}
