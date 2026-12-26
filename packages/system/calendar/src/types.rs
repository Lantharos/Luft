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

/// What stands in a calendar's way, named after the kinds of the service's errors.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename = "CalendarProblem", rename_all = "camelCase")]
pub enum Problem {
    /// Its server can't be reached.
    Offline,
    /// Its server has trouble of its own.
    Unavailable,
    /// Its account needs signing in to again.
    SignIn,
    /// Its server doesn't let Luft in.
    Refused,
    Gone,
    /// There's no calendar at its address.
    NotCalendar,
    /// Its address doesn't start with `https://`.
    Unprotected,
    /// Its events are damaged.
    Unreadable,
    Failed,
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
    /// Why the calendar couldn't be brought up to date the last time.
    pub problem: Option<Problem>,
}

/// How often an event repeats. `Custom` is any rule the other values can't say,
/// and saving an event with it keeps the rule as it is.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Repeat {
    #[default]
    Never,
    Daily,
    Weekly,
    Monthly,
    Yearly,
    Custom,
}

/// What can be changed about an event here.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Access {
    /// Everything, and it can be deleted.
    Full,
    /// Someone else's event you're invited to: only its reminder, and it can be deleted.
    Reminder,
    /// Nothing: its calendar is read-only.
    None,
}

/// Which occurrences of a repeating event a change is for.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Scope {
    One,
    All,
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
    pub repeat: Repeat,
    /// Minutes before the start of the reminder that can be changed, or none.
    /// `alerts` also has any others the event holds.
    pub reminder: Option<u32>,
    pub access: Access,
    /// Changes whenever anything above that can be edited does.
    pub version: String,
}

/// An event to add, or everything that can be edited about one as it should be.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventDraft {
    pub calendar_id: String,
    pub title: String,
    pub start: i64,
    /// For an all-day event, the midnight after its last day.
    pub end: i64,
    #[serde(default)]
    pub all_day: bool,
    /// A place, or the link of an online meeting.
    #[serde(default)]
    pub location: Option<String>,
    #[serde(default)]
    pub repeat: Repeat,
    /// Minutes before the start, or none.
    #[serde(default)]
    pub reminder: Option<u32>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CalendarChange {
    pub title: Option<String>,
    pub color: Option<String>,
    pub shown: Option<bool>,
}
