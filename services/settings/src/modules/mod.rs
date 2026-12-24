mod desktop;
mod devices;
mod system;

use crate::context::Context;
use desktop::{a11y, night_light, xsettings};
use devices::{keyboard, power, printers, rfkill, sound};
use system::security::{network_type, recovery, remote_login, signing_key, usb_protection};
use system::{drives, housekeeping, memory, profile_locks, timezone, watchdog};

pub use memory::Board;

#[derive(Clone, Copy)]
pub enum Module {
    A11y,
    Drives,
    Housekeeping,
    Keyboard,
    Memory,
    NetworkType,
    NightLight,
    Power,
    Printers,
    ProfileLocks,
    Recovery,
    RemoteLogin,
    Rfkill,
    SigningKey,
    Sound,
    Timezone,
    UsbProtection,
    Watchdog,
    Xsettings,
}

impl Module {
    pub const ALL: [Self; 19] = [
        Self::A11y,
        Self::Drives,
        Self::Housekeeping,
        Self::Keyboard,
        Self::Memory,
        Self::NetworkType,
        Self::NightLight,
        Self::Power,
        Self::Printers,
        Self::ProfileLocks,
        Self::Recovery,
        Self::RemoteLogin,
        Self::Rfkill,
        Self::SigningKey,
        Self::Sound,
        Self::Timezone,
        Self::UsbProtection,
        Self::Watchdog,
        Self::Xsettings,
    ];

    pub fn named(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|module| module.name() == name)
    }

    fn name(self) -> &'static str {
        match self {
            Self::A11y => "a11y",
            Self::Drives => "drives",
            Self::Housekeeping => "housekeeping",
            Self::Keyboard => "keyboard",
            Self::Memory => "memory",
            Self::NetworkType => "network-type",
            Self::NightLight => "night-light",
            Self::Power => "power",
            Self::Printers => "printers",
            Self::ProfileLocks => "profile-locks",
            Self::Recovery => "recovery",
            Self::RemoteLogin => "remote-login",
            Self::Rfkill => "rfkill",
            Self::SigningKey => "signing-key",
            Self::Sound => "sound",
            Self::Timezone => "timezone",
            Self::UsbProtection => "usb-protection",
            Self::Watchdog => "watchdog",
            Self::Xsettings => "xsettings",
        }
    }

    pub async fn start(self, context: &Context) {
        let started = match self {
            Self::A11y => a11y::start(context).await,
            Self::Drives => drives::start(context).await,
            Self::Housekeeping => housekeeping::start(context).await,
            Self::Keyboard => keyboard::start(context).await,
            Self::Memory => memory::start(context).await,
            Self::NetworkType => network_type::start(context).await,
            Self::NightLight => night_light::start(context).await,
            Self::Power => power::start(context).await,
            Self::Printers => printers::start(context).await,
            Self::ProfileLocks => profile_locks::start(context).await,
            Self::Recovery => recovery::start(context).await,
            Self::RemoteLogin => remote_login::start(context).await,
            Self::Rfkill => rfkill::start(context).await,
            Self::SigningKey => signing_key::start(context).await,
            Self::Sound => sound::start(context).await,
            Self::Timezone => timezone::start(context).await,
            Self::UsbProtection => usb_protection::start(context).await,
            Self::Watchdog => watchdog::start(context).await,
            Self::Xsettings => xsettings::start(context).await,
        };
        if let Err(error) = started {
            eprintln!("Couldn't start {}: {error}", self.name());
        }
    }
}
