use std::time::Duration;

use luft_software::apps::flatpak::Permissions;
use luft_software::http::{self, missing, offline};
use serde::Deserialize;
use serde::de::DeserializeOwned;

use super::cache::Entry;

const API: &str = "https://flathub.org/api/v2/";
const FRESH: Duration = Duration::from_secs(6 * 60 * 60);

/// What Flathub says about an app.
#[derive(Deserialize)]
pub struct App {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub summary: String,
    #[serde(rename = "type", default)]
    pub kind: String,
    /// What it does, as HTML.
    #[serde(default)]
    pub description: String,
    pub developer_name: Option<String>,
    pub project_license: Option<String>,
    #[serde(default)]
    pub releases: Vec<Release>,
    #[serde(default)]
    pub urls: Urls,
    #[serde(default)]
    pub screenshots: Vec<Screenshot>,
    #[serde(default)]
    metadata: Metadata,
}

#[derive(Deserialize)]
pub struct Release {
    pub version: Option<String>,
    #[serde(rename = "type")]
    kind: Option<String>,
    /// What changed, as HTML.
    pub description: Option<String>,
    timestamp: Option<String>,
}

#[derive(Deserialize, Default)]
pub struct Urls {
    pub homepage: Option<String>,
}

#[derive(Deserialize)]
pub struct Screenshot {
    pub caption: Option<String>,
    #[serde(default)]
    pub sizes: Vec<Size>,
}

#[derive(Deserialize)]
pub struct Size {
    pub src: String,
    width: String,
}

#[derive(Deserialize, Default)]
struct Metadata {
    #[serde(rename = "flathub::verification::verified")]
    verified: Option<bool>,
    #[serde(rename = "flathub::verification::website")]
    website: Option<String>,
    #[serde(rename = "flathub::verification::login_name")]
    login_name: Option<String>,
}

impl App {
    /// The latest release that isn't a development one, if there's any.
    pub fn release(&self) -> Option<&Release> {
        self.releases
            .iter()
            .find(|release| release.kind.as_deref() != Some("development"))
            .or_else(|| self.releases.first())
    }

    pub fn verified(&self) -> bool {
        self.metadata.verified == Some(true)
    }

    /// Who Flathub checked it comes from, such as its website.
    pub fn verified_as(&self) -> Option<&str> {
        let known = [&self.metadata.website, &self.metadata.login_name];
        known.into_iter().flatten().next().map(String::as_str)
    }
}

impl Release {
    /// When it came out, in milliseconds since 1970.
    pub fn published(&self) -> Option<i64> {
        self.timestamp
            .as_ref()?
            .parse::<i64>()
            .ok()?
            .checked_mul(1000)
    }
}

impl Screenshot {
    /// The size whose width is closest to `width`.
    pub fn closest(&self, width: u32) -> Option<&Size> {
        self.sizes
            .iter()
            .min_by_key(|size| size.width.parse().unwrap_or(0_u32).abs_diff(width))
    }
}

/// How big an app is, and what its sandbox opens to it.
#[derive(Deserialize)]
pub struct Summary {
    pub download_size: u64,
    pub installed_size: u64,
    #[serde(default)]
    metadata: Manifest,
}

#[derive(Deserialize, Default)]
struct Manifest {
    permissions: Option<Grants>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "kebab-case")]
struct Grants {
    shared: Option<Vec<String>>,
    sockets: Option<Vec<String>>,
    devices: Option<Vec<String>>,
    filesystems: Option<Vec<String>>,
    session_bus: Option<Bus>,
    system_bus: Option<Bus>,
}

#[derive(Deserialize, Clone)]
struct Bus {
    talk: Option<Vec<String>>,
    own: Option<Vec<String>>,
}

impl Bus {
    fn names(self) -> Vec<String> {
        [self.talk, self.own]
            .into_iter()
            .flatten()
            .flatten()
            .collect()
    }
}

impl Summary {
    pub fn permissions(&self) -> Option<Permissions> {
        let grants = self.metadata.permissions.clone()?;
        Some(Permissions {
            shared: grants.shared.unwrap_or_default(),
            sockets: grants.sockets.unwrap_or_default(),
            devices: grants.devices.unwrap_or_default(),
            filesystems: grants.filesystems.unwrap_or_default(),
            session_bus: grants.session_bus.map(Bus::names).unwrap_or_default(),
            system_bus: grants.system_bus.map(Bus::names).unwrap_or_default(),
        })
    }
}

fn read<T: DeserializeOwned>(text: &str) -> Result<T, String> {
    serde_json::from_str(text).map_err(|error| {
        eprintln!("Flathub answered something else: {error}");
        offline()
    })
}

fn get<T: DeserializeOwned>(path: &str) -> Result<T, String> {
    let entry = Entry::new("flathub", path);
    if let Some(text) = entry.fresh(FRESH) {
        return read(&text);
    }
    let fetched = http::text(&format!("{API}{path}"))
        .and_then(|text| read(&text).map(|answer| (text, answer)));
    match fetched {
        Ok((text, answer)) => {
            entry.store(&text);
            Ok(answer)
        }
        Err(error) if error == missing() => Err(error),
        Err(error) => entry.stale().map_or(Err(error), |text| read(&text)),
    }
}

fn segment(text: &str) -> Result<&str, String> {
    let valid = !text.is_empty()
        && text
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || "._-".contains(character));
    valid.then_some(text).ok_or_else(missing)
}

pub fn app(id: &str) -> Result<App, String> {
    get(&format!("appstream/{}", segment(id)?))
}

pub fn summary(id: &str) -> Result<Summary, String> {
    get(&format!("summary/{}", segment(id)?))
}
