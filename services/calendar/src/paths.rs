use std::env;
use std::path::PathBuf;

use anyhow::{Context, Result};

pub struct Paths {
    pub settings: PathBuf,
    pub local: PathBuf,
    pub cache: PathBuf,
    /// Which alerts are waiting to be shown or put off.
    pub alerts: PathBuf,
}

impl Paths {
    pub fn from_environment() -> Result<Self> {
        let home = PathBuf::from(env::var_os("HOME").context("There's no home folder")?);
        let xdg = |variable: &str, fallback: &str| {
            env::var_os(variable)
                .map(PathBuf::from)
                .unwrap_or_else(|| home.join(fallback))
        };
        Ok(Self {
            settings: xdg("XDG_CONFIG_HOME", ".config").join("luft/calendars.json"),
            local: xdg("XDG_DATA_HOME", ".local/share").join("luft-calendar"),
            cache: xdg("XDG_CACHE_HOME", ".cache").join("luft-calendar"),
            alerts: xdg("XDG_STATE_HOME", ".local/state").join("luft-calendar/alerts.json"),
        })
    }

    pub fn known(&self) -> PathBuf {
        self.cache.join("calendars.json")
    }

    /// Where the events of a calendar that's only on this computer are.
    pub fn kept(&self, calendar: &str) -> PathBuf {
        self.local.join(format!("{calendar}.json"))
    }

    pub fn contents(&self, calendar: &str) -> PathBuf {
        self.cache.join("events").join(format!("{calendar}.json"))
    }
}
