//! What Schelf installs, updates and removes, and where it finds it: shared
//! by the Schelf app and the `schelf` command.

pub mod catalog;
pub mod disk;
pub mod files;
pub mod host;
mod l10n;
pub mod library;
pub mod operations;
mod parallel;
pub mod store;
pub mod tools;
pub mod updates;
