use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::catalog::Kind;
use super::device;
use super::listing::{Declared, ExtensionAccess, Format, Listing, Offer};

/// A store app or extension on this computer, with the access you agreed to.
#[derive(Deserialize, Serialize, Clone)]
pub struct Installed {
    pub kind: Kind,
    pub format: Format,
    pub name: String,
    pub icon: Option<String>,
    pub version: String,
    /// Its id where it's installed: the AppImage's or the extension's.
    pub local: String,
    pub agreed: Option<Declared>,
    pub agreed_extension: Option<ExtensionAccess>,
    /// Whether it's an extension Luft runs in a sandbox, since schelf.store
    /// didn't approve the release installed to run inside Luft.
    #[serde(default)]
    pub sandboxed: bool,
}

impl Installed {
    /// Whether it's an extension that runs inside Luft.
    pub fn inside_luft(&self) -> bool {
        self.format == Format::LuftExtension && !self.sandboxed
    }

    /// Whether it's what `offer` of `listing` installs.
    pub fn is(&self, listing: &Listing, offer: &Offer) -> bool {
        self.version == offer.release.version
            && self.format == offer.format
            && self.sandboxed == listing.sandboxes(offer.release, offer.format)
    }
}

fn path() -> PathBuf {
    device::folder().join("store.json")
}

pub fn all() -> BTreeMap<String, Installed> {
    fs::read(path())
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

/// The ids on this computer of the apps the store manages.
pub fn locals() -> HashSet<String> {
    all()
        .into_values()
        .map(|installed| installed.local)
        .collect()
}

pub fn get(id: &str) -> Option<Installed> {
    all().remove(id)
}

fn save(apps: &BTreeMap<String, Installed>) -> Result<(), String> {
    let text = serde_json::to_vec_pretty(apps).map_err(|error| error.to_string())?;
    crate::disk::replace(&path(), &text).map_err(|error| error.to_string())
}

pub fn put(id: &str, installed: Installed) -> Result<(), String> {
    let mut apps = all();
    apps.insert(id.to_owned(), installed);
    save(&apps)
}

pub fn forget(id: &str) -> Result<(), String> {
    let mut apps = all();
    apps.remove(id);
    save(&apps)
}
