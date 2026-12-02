use serde::{Deserialize, Serialize};
use specta::Type;

/// Where a calendar comes from.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Source {
    /// Kept on this computer only.
    Local,
    /// One of an online account's calendars, `name` being the account's.
    Account { account: String, name: String },
    /// A calendar read from an address, such as a `.ics` subscription.
    Subscription { url: String },
}

#[derive(Clone, Debug, Serialize, Deserialize, Type)]
#[serde(rename = "CalendarInfo", rename_all = "camelCase")]
pub struct Calendar {
    pub id: String,
    pub title: String,
    /// `#rrggbb`.
    pub color: String,
    pub shown: bool,
    pub writable: bool,
    pub source: Source,
    /// Why the calendar couldn't be brought up to date the last time, in English.
    pub problem: Option<String>,
}

/// One occurrence of an event. Times are milliseconds since 1970; an all-day
/// event starts and ends at local midnight.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    pub id: String,
    pub calendar_id: String,
    pub title: String,
    pub start: i64,
    pub end: i64,
    pub all_day: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub join_url: Option<String>,
    /// When to remind people, in milliseconds since 1970.
    #[serde(default)]
    pub alerts: Vec<i64>,
}

/// An event to add, or what an event becomes when it's edited.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewEvent {
    pub title: String,
    pub start: i64,
    pub end: i64,
    #[serde(default)]
    pub all_day: bool,
    #[serde(default)]
    pub location: Option<String>,
    #[serde(default)]
    pub join_url: Option<String>,
    /// Minutes before the start to remind people, or none.
    #[serde(default)]
    pub alert: Option<u32>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CalendarChange {
    pub title: Option<String>,
    pub color: Option<String>,
    pub shown: Option<bool>,
}
