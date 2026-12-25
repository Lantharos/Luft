use serde::Deserialize;
use specta::Type;

use crate::app::settings::Settings;

#[derive(Deserialize, Type)]
pub struct Path {
    pub path: String,
}

#[derive(Deserialize, Type)]
pub struct Link {
    pub uri: String,
    pub token: Option<String>,
}

#[derive(Deserialize, Type)]
pub struct Handoff {
    pub path: String,
    pub token: Option<String>,
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Listing {
    pub path: String,
    pub show_hidden: bool,
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Counting {
    pub paths: Vec<String>,
    pub show_hidden: bool,
}

#[derive(Deserialize, Type)]
pub struct NewEntry {
    pub path: String,
    pub name: String,
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Rename {
    pub path: String,
    pub new_name: String,
}

#[derive(Deserialize, Type)]
pub struct Transfer {
    pub sources: Vec<String>,
    pub destination: String,
}

#[derive(Deserialize, Type)]
pub struct Paths {
    pub paths: Vec<String>,
}

#[derive(Deserialize, Type)]
pub struct Watching {
    pub viewer: u32,
    pub paths: Vec<String>,
}

#[derive(Deserialize, Type)]
pub struct Chooser {
    pub request: u32,
}

#[derive(Deserialize, Type)]
pub struct Chosen {
    pub request: u32,
    pub paths: Vec<String>,
    pub filter: Option<u32>,
}

#[derive(Deserialize, Type)]
pub struct Ids {
    pub ids: Vec<String>,
}

#[derive(Deserialize, Type)]
pub struct Id {
    pub id: String,
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct MountPoint {
    pub mount_point: String,
    pub token: Option<String>,
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TrashLocation {
    pub trash_path: Option<String>,
}

#[derive(Deserialize, Type)]
pub struct SettingsUpdate {
    pub settings: Settings,
}

#[derive(Deserialize, Type)]
pub struct VcsRoot {
    pub root: String,
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct VcsDiff {
    pub root: String,
    pub file_path: Option<String>,
}

#[derive(Deserialize, Type)]
pub struct VcsSave {
    pub root: String,
    pub message: String,
    pub files: Option<Vec<String>>,
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WindowsDevice {
    pub device: String,
    pub read_only: bool,
}
