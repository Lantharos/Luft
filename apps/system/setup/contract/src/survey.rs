use luft_disks::udisks::snapshot::Kind;
use luft_meet::regional::Hints;
use luft_meet::{Intent, Room};
use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Survey {
    pub drives: Vec<Drive>,
    pub hints: Hints,
    pub smallest_system: u64,
    pub meet: Option<MeetSurvey>,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Type)]
pub struct Space {
    pub offset: u64,
    pub size: u64,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case")]
pub enum DriveBlock {
    Running,
    ReadOnly,
    TooSmall,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Drive {
    pub block: String,
    pub device: String,
    pub name: String,
    pub size: u64,
    pub kind: Kind,
    pub removable: bool,
    pub blocked: Option<DriveBlock>,
    pub partitions: usize,
    pub esp: Option<Space>,
    pub startup_space: u64,
    pub windows: Option<WindowsVolume>,
    /// The names of the Linux systems installed on it.
    pub linux: Vec<String>,
    pub free: Vec<Space>,
    pub meet: bool,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case")]
pub enum WindowsBlock {
    Bitlocker,
    Hibernated,
    Dirty,
    Full,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WindowsVolume {
    pub block: String,
    pub offset: u64,
    pub size: u64,
    pub used: u64,
    pub smallest: u64,
    pub room: u64,
    pub version: Option<String>,
    pub fast_startup: bool,
    pub universal_clock: bool,
    pub bluetooth: usize,
    pub blocked: Option<WindowsBlock>,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct MovingBox {
    pub bytes: u64,
    pub full_name: Option<String>,
    pub user_name: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct MeetSurvey {
    pub drive: String,
    pub space: Option<Space>,
    pub other_drive: bool,
    pub intent: Intent,
    pub room: Option<Room>,
    pub moving_box: bool,
}
