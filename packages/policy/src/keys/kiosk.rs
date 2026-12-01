use std::fs;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::Policy;

/// Present while an administrator has left the kiosk, until the computer starts again.
pub const KIOSK_LEFT: &str = "/run/luft/kiosk/left";
/// The confined accounts an administrator let out for now, by number, one a line.
pub const KIOSK_UNLOCKED: &str = "/run/luft/kiosk/unlocked";

/// The confined accounts out of their confinement as appguard last applied them, in the same
/// form, so whoever unlocks an account can wait for it to take effect.
pub const KIOSK_APPLIED: &str = "/run/luft/kiosk/applied";

/// Whether an administrator let the account `uid` out of its confinement for now.
pub fn kiosk_unlocked(uid: u32) -> bool {
    fs::read_to_string(KIOSK_UNLOCKED)
        .is_ok_and(|text| text.lines().any(|line| line.trim().parse() == Ok(uid)))
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct KioskPolicy {
    /// The account that signs in by itself and shows only the kiosk.
    pub account: Option<String>,
    /// The one app the kiosk shows full screen, by its app ID.
    pub app: Option<String>,
    /// The website a web kiosk shows, the browser kept from every other.
    pub site: Option<String>,
    /// Seconds without input after which the kiosk starts over clean.
    pub reset_after: Option<u32>,
    /// The time of day the kiosk starts over clean, such as `03:00`.
    pub reset_at: Option<TimeOfDay>,
}

/// What a kiosk shows.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Shown<'a> {
    App(&'a str),
    Site(&'a str),
}

impl KioskPolicy {
    /// The kiosk's account and what it shows, once the policy names both.
    pub fn running(&self) -> Option<(&str, Shown<'_>)> {
        let shown = match (&self.site, &self.app) {
            (Some(site), _) => Shown::Site(site),
            (None, Some(app)) => Shown::App(app),
            (None, None) => return None,
        };
        Some((self.account.as_deref()?, shown))
    }
}

/// A time of day as `HH:MM` on the 24-hour clock.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Type)]
#[serde(try_from = "String", into = "String")]
#[specta(transparent)]
pub struct TimeOfDay(String);

impl TimeOfDay {
    pub fn hour_and_minute(&self) -> (u8, u8) {
        let (hour, minute) = self.0.split_once(':').expect("checked when read");
        (
            hour.parse().expect("checked when read"),
            minute.parse().expect("checked when read"),
        )
    }
}

impl TryFrom<String> for TimeOfDay {
    type Error = String;

    fn try_from(text: String) -> Result<Self, String> {
        let valid = text.split_once(':').is_some_and(|(hour, minute)| {
            hour.len() == 2
                && minute.len() == 2
                && hour.parse::<u8>().is_ok_and(|hour| hour < 24)
                && minute.parse::<u8>().is_ok_and(|minute| minute < 60)
        });
        if valid {
            Ok(Self(text))
        } else {
            Err(format!(
                "expected a time of day such as \"03:00\", not \"{text}\""
            ))
        }
    }
}

impl From<TimeOfDay> for String {
    fn from(time: TimeOfDay) -> Self {
        time.0
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct OneAppPolicy {
    /// The accounts that sign in as usual and get only `apps`.
    pub accounts: Vec<String>,
    /// The apps these accounts may open, by their app ID.
    pub apps: Vec<String>,
    pub file_picker: FilePicker,
}

/// Where apps of a one-app account may open and save files.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "lowercase")]
pub enum FilePicker {
    /// Only in the account's Documents folder.
    #[default]
    Documents,
    /// Nowhere: apps can't ask for files.
    Off,
}

/// How the policy confines an account to what it may open.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Confined<'a> {
    Kiosk(Shown<'a>),
    OneApp(&'a OneAppPolicy),
}

impl Policy {
    pub fn confines(&self, account: &str) -> Option<Confined<'_>> {
        if let Some((kiosk, shown)) = self.kiosk.running()
            && kiosk == account
        {
            return Some(Confined::Kiosk(shown));
        }
        self.one_app
            .accounts
            .iter()
            .any(|listed| listed == account)
            .then_some(Confined::OneApp(&self.one_app))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn times_of_day_are_hours_and_minutes() {
        let time = TimeOfDay::try_from("03:30".to_owned()).unwrap();
        assert_eq!(time.hour_and_minute(), (3, 30));
        for wrong in ["3:00", "24:00", "12:60", "noon", "12:00:00"] {
            assert!(TimeOfDay::try_from(wrong.to_owned()).is_err(), "{wrong}");
        }
    }

    #[test]
    fn the_kiosk_account_and_one_app_accounts_are_confined() {
        let policy = Policy {
            kiosk: KioskPolicy {
                account: Some("kiosk".into()),
                site: Some("https://intranet.example".into()),
                ..KioskPolicy::default()
            },
            one_app: OneAppPolicy {
                accounts: vec!["front-desk".into()],
                apps: vec!["com.example.Pos".into()],
                file_picker: FilePicker::Off,
            },
            ..Policy::default()
        };
        assert_eq!(
            policy.confines("kiosk"),
            Some(Confined::Kiosk(Shown::Site("https://intranet.example")))
        );
        assert_eq!(
            policy.confines("front-desk"),
            Some(Confined::OneApp(&policy.one_app))
        );
        assert_eq!(policy.confines("ada"), None);
        let unfinished = Policy {
            kiosk: KioskPolicy {
                account: Some("kiosk".into()),
                ..KioskPolicy::default()
            },
            ..Policy::default()
        };
        assert_eq!(unfinished.confines("kiosk"), None);
    }
}
