use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Serialize, Deserialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Target {
    Whole { drive: String },
    Alongside { drive: String, size: u64 },
    Free { drive: String, offset: u64 },
}

#[derive(Serialize, Deserialize, Default, Clone, Copy, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct WindowsChoices {
    pub fast_startup_off: bool,
    pub universal_clock: bool,
    pub bluetooth: bool,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct InstallPlan {
    pub target: Target,
    pub variant: String,
    #[serde(default)]
    pub windows: WindowsChoices,
    #[serde(default)]
    pub for_someone_else: bool,
    /// An organization's enrollment file the new system joins.
    #[serde(default)]
    pub organization: Option<String>,
}
