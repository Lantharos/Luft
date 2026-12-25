use chrono::{DateTime, NaiveDateTime, Utc};
use rrule::Tz;

use super::{Property, WALL, at_wall, local_date, local_zone, zone};

/// How a file writes an event's times: as whole days, in UTC, by whatever
/// clock is on the wall, or by the clock of one zone.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Frame {
    Days,
    Utc,
    Floating,
    Zone(String),
}

impl Frame {
    pub fn of(property: &Property) -> Self {
        let value = property.value.trim();
        if value.len() == 8 || property.param("VALUE") == Some("DATE") {
            Frame::Days
        } else if value.ends_with(['Z', 'z']) {
            Frame::Utc
        } else {
            property
                .param("TZID")
                .map_or(Frame::Floating, |tzid| Frame::Zone(tzid.to_owned()))
        }
    }

    /// The frame new events are written in.
    pub fn here() -> Self {
        local_zone().map_or(Frame::Utc, Frame::Zone)
    }

    pub fn zone(&self) -> Tz {
        match self {
            Frame::Days | Frame::Floating => Tz::LOCAL,
            Frame::Utc => Tz::UTC,
            Frame::Zone(tzid) => zone(tzid),
        }
    }

    pub fn wall(&self, at: DateTime<Tz>) -> NaiveDateTime {
        at.with_timezone(&self.zone()).naive_local()
    }

    pub fn at(&self, wall: NaiveDateTime) -> DateTime<Tz> {
        at_wall(self.zone(), wall)
    }

    pub fn value(&self, at: DateTime<Tz>) -> String {
        match self {
            Frame::Days => local_date(at).format("%Y%m%d").to_string(),
            Frame::Utc => at.with_timezone(&Utc).format("%Y%m%dT%H%M%SZ").to_string(),
            Frame::Floating | Frame::Zone(_) => self.wall(at).format(WALL).to_string(),
        }
    }

    /// A property naming each of `instants`.
    pub fn list(&self, name: &str, instants: &[DateTime<Tz>]) -> Property {
        let values: Vec<String> = instants.iter().map(|at| self.value(*at)).collect();
        let property = Property::new(name, values.join(","));
        match self {
            Frame::Days => property.with("VALUE", "DATE"),
            Frame::Zone(tzid) => property.with("TZID", tzid),
            Frame::Utc | Frame::Floating => property,
        }
    }

    pub fn write(&self, name: &str, at: DateTime<Tz>) -> Property {
        self.list(name, &[at])
    }
}
