use luft_policy::{Confined, Policy};
use serde::Serialize;

/// How the organization confines the account Settings runs in.
#[derive(Serialize, specta::Type)]
#[serde(rename_all = "kebab-case")]
pub enum Confinement {
    Kiosk,
    OneApp,
}

pub fn confinement() -> Option<Confinement> {
    if luft_policy::kiosk_unlocked(uzers::get_current_uid()) {
        return None;
    }
    let account = uzers::get_current_username()?;
    match Policy::load().confines(&account.to_string_lossy())? {
        Confined::Kiosk(_) => Some(Confinement::Kiosk),
        Confined::OneApp(_) => Some(Confinement::OneApp),
    }
}
