//! What Disks does with the computer's drives.

mod actions;
mod copying;
pub mod images;
mod l10n;
mod launch;
pub mod space;
mod trust;
mod udisks;

pub use actions::{drive, encryption, formatting, permission, plan, systems, volume};
pub use launch::{Opened, opened_with};
pub use luft_disks::mounting;
pub use luft_disks::partitions::Place;
pub use luft_disks::udisks::snapshot::Drive;
pub use luft_trust::Outcome;
pub use trust::{Protection, drives as protection, watch as watch_protection};
pub use udisks::watch::{Change, drives, watch};
