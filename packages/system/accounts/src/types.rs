use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Provider {
    Onedrive,
    Dropbox,
    Icloud,
    Nextcloud,
    Webdav,
    Google,
    Caldav,
}

impl Provider {
    pub const ALL: [Provider; 7] = [
        Provider::Onedrive,
        Provider::Dropbox,
        Provider::Icloud,
        Provider::Nextcloud,
        Provider::Webdav,
        Provider::Google,
        Provider::Caldav,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Provider::Onedrive => "OneDrive",
            Provider::Dropbox => "Dropbox",
            Provider::Icloud => "iCloud Drive",
            Provider::Nextcloud => "Nextcloud",
            Provider::Webdav => "WebDAV",
            Provider::Google => "Google",
            Provider::Caldav => "Calendar",
        }
    }

    /// What an account of this kind can be used for.
    pub fn services(self) -> &'static [Service] {
        match self {
            Provider::Onedrive | Provider::Icloud | Provider::Nextcloud | Provider::Google => {
                &[Service::Files, Service::Calendars]
            }
            Provider::Dropbox | Provider::Webdav => &[Service::Files],
            Provider::Caldav => &[Service::Calendars],
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Service {
    Files,
    Calendars,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Standing {
    Ready,
    SignInAgain { reason: String },
}

#[derive(Clone, Debug, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    pub provider: Provider,
    pub name: String,
    pub user: String,
    pub server: Option<String>,
    pub services: Vec<Service>,
    pub standing: Standing,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Credentials {
    pub server: Option<String>,
    pub user: Option<String>,
    pub password: Option<String>,
    /// What the account is for; all its provider offers when empty.
    #[serde(default)]
    pub services: Vec<Service>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Phone {
    pub id: String,
    pub number: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "step", rename_all = "camelCase")]
pub enum Step {
    Working,
    Browser { url: String },
    Code { prompt: String, texted: bool },
    Phones { phones: Vec<Phone> },
    Approve,
    Done { account: String },
    Failed { message: String },
}

impl Step {
    pub fn finished(&self) -> bool {
        matches!(self, Step::Done { .. } | Step::Failed { .. })
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Answer {
    Code { code: String },
    Text,
    Phone { id: String },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum DriveState {
    Connecting,
    Ready,
    Offline,
    SignInAgain,
    Problem,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Pause {
    Metered,
    Battery,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Side {
    ThisDevice,
    Cloud,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename = "CloudConflict", rename_all = "camelCase")]
pub struct Conflict {
    pub path: String,
    pub copy: String,
    pub copy_from: Side,
    pub at: u64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Usage {
    pub used: u64,
    pub total: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Drive {
    pub account: String,
    pub provider: Provider,
    pub name: String,
    pub path: String,
    pub state: DriveState,
    pub problem: Option<String>,
    pub paused: Option<Pause>,
    pub syncing: u32,
    pub usage: Option<Usage>,
    pub kept: Vec<String>,
    pub conflicts: Vec<Conflict>,
    pub share_links: bool,
    pub web: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum FileState {
    Online,
    Local,
    Syncing,
}

/// An account whose calendars Luft's calendar service brings to the desktop.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarAccount {
    pub id: String,
    pub provider: Provider,
    pub name: String,
}

/// How the calendar service reaches an account's calendars. It holds a
/// password or token, so it only ever travels through a pipe.
#[derive(Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum CalendarAccess {
    Caldav {
        url: String,
        user: String,
        password: String,
    },
    CaldavToken {
        url: String,
        token: String,
    },
    Graph {
        token: String,
    },
}

/// What a Google document is, which decides how it opens and what it can be
/// downloaded as.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum DocumentKind {
    Document,
    Spreadsheet,
    Presentation,
    Drawing,
    Form,
    Other,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    Office,
    OpenDocument,
    Pdf,
    Csv,
    Png,
    Svg,
}

impl DocumentKind {
    pub fn formats(self) -> &'static [ExportFormat] {
        use ExportFormat::{Csv, Office, OpenDocument, Pdf, Png, Svg};
        match self {
            DocumentKind::Document | DocumentKind::Presentation => &[Office, OpenDocument, Pdf],
            DocumentKind::Spreadsheet => &[Office, OpenDocument, Pdf, Csv],
            DocumentKind::Drawing => &[Png, Svg, Pdf],
            DocumentKind::Form | DocumentKind::Other => &[],
        }
    }
}

/// A Google Docs, Sheets or Slides file, or another one that only opens on
/// the web. They have no file in the drive's folder, so they're listed apart.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub name: String,
    pub kind: DocumentKind,
    /// Seconds since the Unix epoch.
    pub modified: u64,
    pub link: String,
    /// What it can be downloaded as.
    pub formats: Vec<ExportFormat>,
}
