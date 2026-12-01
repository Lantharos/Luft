use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct AppearancePolicy {
    /// The picture every desktop and the login screen shows.
    pub wallpaper: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct RegionPolicy {
    /// A time zone from the tz database, such as `Europe/Tirane`.
    pub time_zone: Option<String>,
    /// A locale every account and the login screen use, such as `sq_AL.UTF-8`.
    pub language: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct SettingsPolicy {
    /// Pages Settings doesn't show, such as `bluetooth` or `network/vpn`.
    pub hidden: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "kebab-case", deny_unknown_fields, default)]
pub struct AppsPolicy {
    /// Apps left out of Start, search and Open with, by their app ID.
    pub hidden: Vec<String>,
    /// Apps nobody but administrators can run, by their app ID.
    pub blocked: Vec<String>,
    /// Apps every account gets: a schelf.store app ID, or `flathub:` and a Flathub app ID.
    pub installed: Vec<String>,
    /// Whether programs people download or make themselves run. Off, only the system's own
    /// programs and Flatpaks installed for everyone run for anyone but administrators.
    pub downloaded: bool,
}

impl Default for AppsPolicy {
    fn default() -> Self {
        Self {
            hidden: Vec::new(),
            blocked: Vec::new(),
            installed: Vec::new(),
            downloaded: true,
        }
    }
}

impl AppsPolicy {
    pub fn hides(&self, app: &str) -> bool {
        let app = app.strip_suffix(".desktop").unwrap_or(app);
        self.hidden
            .iter()
            .chain(&self.blocked)
            .any(|listed| listed == app)
    }

    pub fn blocks(&self, app: &str) -> bool {
        let app = app.strip_suffix(".desktop").unwrap_or(app);
        self.blocked.iter().any(|listed| listed == app)
    }

    /// The schelf.store apps every account gets.
    pub fn from_store(&self) -> impl Iterator<Item = &str> {
        self.installed
            .iter()
            .filter(|app| !app.starts_with(FLATHUB))
            .map(String::as_str)
    }

    /// The Flathub apps every account gets.
    pub fn from_flathub(&self) -> impl Iterator<Item = &str> {
        self.installed
            .iter()
            .filter_map(|app| app.strip_prefix(FLATHUB))
    }
}

const FLATHUB: &str = "flathub:";
