use sabine::AppEvent;
use serde::Serialize;
use specta::Type;

use super::Values;

pub const LINES_CHANGED: AppEvent<Lines> = AppEvent::new("appearance.lines");

const KESTREL: &str = "com.lantharos.luft";
const LINES: &str = "app-lines";

#[derive(Clone, Copy, Default, PartialEq, Serialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Lines {
    #[default]
    None,
    #[serde(rename = "lines")]
    Rule,
    Scanlines,
}

impl Lines {
    pub fn from(values: &Values) -> Self {
        let style = values.get::<String>(KESTREL, LINES);
        match style.as_deref() {
            Some("lines") => Self::Rule,
            Some("scanlines") => Self::Scanlines,
            _ => Self::None,
        }
    }
}

pub fn changed(namespace: &str, key: &str) -> bool {
    namespace == KESTREL && key == LINES
}
