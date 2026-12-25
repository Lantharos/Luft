use std::sync::Arc;

use chrono::{DateTime, NaiveDateTime, Utc};
use rrule::Tz;

use super::{Clock, OwnZone, Property, WALL, local_date, local_zone, zone};

/// How a file writes an event's times: as whole days, in UTC, by whatever
/// clock is on the wall, by the clock of one zone, or of one the file defines.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Frame {
    Days,
    Utc,
    Floating,
    Zone(String),
    Own(String, Arc<OwnZone>),
}

impl Frame {
    pub fn of(property: &Property) -> Self {
        let value = property.value.trim();
        if value.len() == 8 || property.param("VALUE") == Some("DATE") {
            Frame::Days
        } else if value.ends_with(['Z', 'z']) {
            Frame::Utc
        } else {
            match (property.param("TZID"), &property.own_zone) {
                (Some(tzid), Some(own)) => Frame::Own(tzid.to_owned(), own.clone()),
                (Some(tzid), None) => Frame::Zone(tzid.to_owned()),
                (None, _) => Frame::Floating,
            }
        }
    }

    /// The frame new events are written in.
    pub fn here() -> Self {
        local_zone().map_or(Frame::Utc, Frame::Zone)
    }

    pub fn clock(&self) -> Clock {
        match self {
            Frame::Days | Frame::Floating => Clock::Known(Tz::LOCAL),
            Frame::Utc => Clock::Known(Tz::UTC),
            Frame::Zone(tzid) => Clock::Known(zone(tzid)),
            Frame::Own(_, own) => Clock::Own(own.clone()),
        }
    }

    pub fn wall(&self, at: DateTime<Tz>) -> NaiveDateTime {
        self.clock().wall(at)
    }

    pub fn at(&self, wall: NaiveDateTime) -> DateTime<Tz> {
        self.clock().at(wall)
    }

    pub fn value(&self, at: DateTime<Tz>) -> String {
        match self {
            Frame::Days => local_date(at).format("%Y%m%d").to_string(),
            Frame::Utc => at.with_timezone(&Utc).format("%Y%m%dT%H%M%SZ").to_string(),
            Frame::Floating | Frame::Zone(_) | Frame::Own(..) => {
                self.wall(at).format(WALL).to_string()
            }
        }
    }

    /// A property naming each of `instants`.
    pub fn list(&self, name: &str, instants: &[DateTime<Tz>]) -> Property {
        let values: Vec<String> = instants.iter().map(|at| self.value(*at)).collect();
        let property = Property::new(name, values.join(","));
        match self {
            Frame::Days => property.with("VALUE", "DATE"),
            Frame::Zone(tzid) => property.with("TZID", tzid),
            Frame::Own(tzid, own) => Property {
                own_zone: Some(own.clone()),
                ..property.with("TZID", tzid)
            },
            Frame::Utc | Frame::Floating => property,
        }
    }

    pub fn write(&self, name: &str, at: DateTime<Tz>) -> Property {
        self.list(name, &[at])
    }
}
