use sabine::AppEvent;
use serde::Serialize;
use specta::Type;

use super::Values;

pub const POSTURE_CHANGED: AppEvent<Posture> = AppEvent::new("appearance.posture");

const KESTREL: &str = "com.lantharos.luft";
const TABLET_MODE: &str = "tablet-mode";

/// Whether the computer is used as a laptop or folded into a tablet.
#[derive(Clone, Copy, Default, PartialEq, Serialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Posture {
    #[default]
    Laptop,
    Tablet,
}

impl Posture {
    pub fn from(values: &Values) -> Self {
        let tablet = values.get::<bool>(KESTREL, TABLET_MODE).unwrap_or(false);
        if tablet { Self::Tablet } else { Self::Laptop }
    }
}

pub fn changed(namespace: &str, key: &str) -> bool {
    namespace == KESTREL && key == TABLET_MODE
}
