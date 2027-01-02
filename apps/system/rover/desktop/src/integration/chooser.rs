use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Type)]
#[serde(rename_all = "camelCase")]
pub enum ChooserMode {
    Open,
    Save,
    SaveFiles,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ChooserFilter {
    pub name: String,
    pub patterns: Vec<String>,
    pub mime_types: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ChooserConfig {
    pub mode: ChooserMode,
    pub title: String,
    pub accept_label: String,
    pub directory: bool,
    pub multiple: bool,
    pub current_folder: Option<String>,
    pub current_name: Option<String>,
    pub files: Vec<String>,
    pub filters: Vec<ChooserFilter>,
    pub filter: Option<u32>,
    pub root: Option<String>,
}

#[derive(Debug, Default, Serialize, Deserialize)]
pub struct ChooserResponse {
    pub accepted: bool,
    pub paths: Vec<String>,
    pub filter: Option<u32>,
}
