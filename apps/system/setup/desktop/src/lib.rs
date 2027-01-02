pub mod hardware;
pub mod installer;
pub mod key_drives;
pub mod regional;
pub mod session;
pub mod sign_in;
pub mod trust;

pub use luft_installer_contract as contract;
pub use luft_joining as joining;
pub use luft_meet::Intent;
pub use luft_network as network;
pub use luft_policy::EncryptionPolicy;

use luft_i18n::{Localizer, localizer};
use luft_meet::Handoff;

const MEET_NOTES: &str = "/run/initramfs/live/meet.json";

pub static L10N: Localizer = localizer!("locales", ["desktop"]);

/// Why Luft was started, when Meet Luft started it from Windows.
pub fn meet_intent() -> Option<Intent> {
    let notes = std::fs::read_to_string(MEET_NOTES).ok()?;
    Handoff::parse(&notes).ok().map(|handoff| handoff.intent)
}

/// What this computer's organization decides about encryption.
pub fn encryption() -> EncryptionPolicy {
    luft_policy::Policy::load().encryption
}
