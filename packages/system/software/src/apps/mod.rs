pub mod appimage;
mod chromium;
pub mod debian;
mod desktop;
pub mod flatpak;
mod operand;
#[cfg(feature = "system")]
pub mod places;
pub mod program;
pub mod startup;
pub mod updates;
