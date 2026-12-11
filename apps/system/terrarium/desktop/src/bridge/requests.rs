use luft_machines::types::Change;
use serde::Deserialize;
use specta::Type;

#[derive(Deserialize, Type)]
pub struct Id {
    pub id: String,
}

#[derive(Deserialize, Type)]
pub struct Stop {
    pub id: String,
    pub force: bool,
}

#[derive(Deserialize, Type)]
pub struct Named {
    pub id: String,
    pub name: String,
}

#[derive(Deserialize, Type)]
pub struct SnapshotOf {
    pub id: String,
    pub snapshot: String,
}

#[derive(Deserialize, Type)]
pub struct Changing {
    pub id: String,
    pub change: Change,
}

#[derive(Deserialize, Type)]
pub struct Watching {
    pub watching: bool,
}

#[derive(Deserialize, Type)]
pub struct Show {
    /// The native surface the page made, in its own window.
    pub surface: u64,
    /// What the page calls this screen, to tell its events and fitting apart from other windows'.
    pub display: String,
    pub machine: String,
}

#[derive(Deserialize, Type)]
pub struct FitScreen {
    pub display: String,
    pub width: u32,
    pub height: u32,
    pub scale: f64,
}
