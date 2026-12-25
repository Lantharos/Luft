use sabine::AppEvent;
use serde::Serialize;
use specta::Type;

use super::Values;

pub const CORNERS_CHANGED: AppEvent<Corners> = AppEvent::new("appearance.corners");

const KESTREL: &str = "com.lantharos.luft";
const ROUNDED: &str = "rounded-window-corners";

#[derive(Clone, Copy, Default, PartialEq, Serialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Corners {
    #[default]
    Rounded,
    Square,
}

impl Corners {
    pub fn from(values: &Values) -> Self {
        let rounded = values.get::<bool>(KESTREL, ROUNDED).unwrap_or(true);
        if rounded { Self::Rounded } else { Self::Square }
    }
}

pub fn changed(namespace: &str, key: &str) -> bool {
    namespace == KESTREL && key == ROUNDED
}
