use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case")]
pub enum UsbProtectionMode {
    Off,
    WhileLocked,
    NoDrives,
    KnownOnly,
}

impl UsbProtectionMode {
    pub fn name(self) -> &'static str {
        match self {
            Self::Off => "off",
            Self::WhileLocked => "while-locked",
            Self::NoDrives => "no-drives",
            Self::KnownOnly => "known-only",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct UsbPolicy {
    pub protection: Option<UsbProtectionMode>,
    pub read_only: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct DevicesPolicy {
    pub camera: bool,
    pub microphone: bool,
    pub bluetooth: bool,
}

impl Default for DevicesPolicy {
    fn default() -> Self {
        Self {
            camera: true,
            microphone: true,
            bluetooth: true,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct ScreenCapturePolicy {
    pub screenshots: bool,
    pub recording: bool,
}

impl Default for ScreenCapturePolicy {
    fn default() -> Self {
        Self {
            screenshots: true,
            recording: true,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case")]
pub enum Erasing {
    Everyone,
    Administrators,
    NoOne,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct ErasePolicy {
    pub allowed: Option<Erasing>,
}
