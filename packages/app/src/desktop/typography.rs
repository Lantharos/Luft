use sabine::AppEvent;
use serde::Serialize;
use specta::Type;

use super::Values;
use crate::pango::{INTERFACE, INTERFACE_FONT, MONOSPACE_FONT, family};

pub const TYPOGRAPHY_CHANGED: AppEvent<Typography> = AppEvent::new("appearance.typography");

const TEXT_SCALE: &str = "text-scaling-factor";

#[derive(Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Typography {
    interface: Option<String>,
    monospace: Option<String>,
    text_scale: f64,
}

impl Default for Typography {
    fn default() -> Self {
        Self {
            interface: None,
            monospace: None,
            text_scale: 1.0,
        }
    }
}

fn text(values: &Values, key: &str) -> Option<String> {
    let description = values.get::<String>(INTERFACE, key)?;
    Some(family(&description)).filter(|family| !family.is_empty())
}

impl Typography {
    pub fn from(values: &Values) -> Self {
        Self {
            interface: text(values, INTERFACE_FONT),
            monospace: text(values, MONOSPACE_FONT),
            text_scale: values.get::<f64>(INTERFACE, TEXT_SCALE).unwrap_or(1.0),
        }
    }
}

pub fn changed(namespace: &str, key: &str) -> bool {
    namespace == INTERFACE && [INTERFACE_FONT, MONOSPACE_FONT, TEXT_SCALE].contains(&key)
}
