use sabine::AppEvent;
use serde::Serialize;
use specta::Type;

use super::Values;

pub const MOTION_CHANGED: AppEvent<Motion> = AppEvent::new("appearance.motion");

const INTERFACE: &str = "org.gnome.desktop.interface";
const ANIMATIONS: &str = "enable-animations";
const APPEARANCE: &str = "org.freedesktop.appearance";
const REDUCED_MOTION: &str = "reduced-motion";

#[derive(Clone, Copy, Default, PartialEq, Serialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Motion {
    #[default]
    Full,
    Reduced,
    Off,
}

impl Motion {
    pub fn from(values: &Values) -> Self {
        let animations = values.get::<bool>(INTERFACE, ANIMATIONS).unwrap_or(true);
        let reduced = values.get::<u32>(APPEARANCE, REDUCED_MOTION) == Some(1);
        match (animations, reduced) {
            (false, _) => Self::Off,
            (true, true) => Self::Reduced,
            (true, false) => Self::Full,
        }
    }
}

pub fn changed(namespace: &str, key: &str) -> bool {
    (namespace == INTERFACE && key == ANIMATIONS)
        || (namespace == APPEARANCE && key == REDUCED_MOTION)
}
