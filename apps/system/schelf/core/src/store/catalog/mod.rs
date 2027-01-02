use std::collections::{BTreeMap, HashSet};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;

use luft_software::http::missing;
use serde::de::IgnoredAny;
use serde::{Deserialize, Serialize};
use specta::Type;

mod fedora;
mod front;

use super::device;
use super::listing::channel;
use super::signed::{self, Age};
use crate::host;

pub use front::Front;

const STORE: &str = "index/v1/catalog.json";
const FLATHUB: &str = "index/v1/mirror/flathub.json";
const FRESH: Duration = Duration::from_secs(6 * 60 * 60);
const SHORTEST_QUERY: usize = 2;

static CURRENT: RwLock<Option<Arc<Catalog>>> = RwLock::new(None);
static LOADING: Mutex<()> = Mutex::new(());

#[derive(
    Deserialize, Serialize, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug, Default, Type,
)]
#[serde(rename_all = "lowercase")]
pub enum Origin {
    #[default]
    Schelf,
    Flathub,
    Fedora,
}

#[derive(Deserialize, Serialize, Clone, Copy, PartialEq, Eq, Debug, Default, Type)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    #[default]
    App,
    Extension,
}

#[derive(Deserialize, Clone)]
pub struct Publisher {
    pub name: String,
    pub verified: bool,
}

/// One app or extension as the store's catalog, its Flathub mirror or Fedora list it.
#[derive(Deserialize, Clone)]
pub struct Entry {
    pub id: String,
    #[serde(default)]
    pub kind: Kind,
    #[serde(default)]
    pub origin: Origin,
    pub name: String,
    #[serde(default)]
    pub summary: String,
    pub icon: Option<String>,
    pub art: Option<String>,
    #[serde(default)]
    pub art_dark: Option<String>,
    #[serde(default)]
    pub video: Option<String>,
    #[serde(default)]
    pub brand_color: Option<String>,
    #[serde(default)]
    pub categories: Vec<String>,
    #[serde(default)]
    pub keywords: Vec<String>,
    pub publisher: Option<Publisher>,
    #[serde(default)]
    platforms: BTreeMap<String, IgnoredAny>,
    pub package: Option<String>,
    pub updated: Option<String>,
    #[serde(default, rename = "installs_30d")]
    pub installs: u64,
}

impl Entry {
    /// Whether it has a stable release this computer installs, a file for it
    /// to download, or may be out only on the preview channel it follows,
    /// which the catalog doesn't list. An app only for other systems, or only
    /// useful there, isn't shown, and neither is one that comes with Luft.
    fn runs_here(&self) -> bool {
        let any_system = self.kind == Kind::App && self.platforms.contains_key(device::ANY_SYSTEM);
        if !device::useful_here(&self.id) {
            return false;
        }
        if self.origin != Origin::Schelf {
            return true;
        }
        if host::ships(&self.id) {
            return false;
        }
        any_system
            || device::platforms(self.kind)
                .iter()
                .any(|name| self.platforms.contains_key(*name))
            || (self.platforms.is_empty() && channel::follows_preview(&self.id))
    }

    fn in_category(&self, category: &str) -> bool {
        self.categories
            .iter()
            .any(|listed| category_of(listed) == Some(category))
    }
}

/// What the pages show of an entry.
#[derive(Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct CatalogApp {
    pub id: String,
    pub kind: Kind,
    pub origin: Origin,
    pub name: String,
    pub summary: String,
    pub icon: Option<String>,
    /// Its first screenshot.
    pub art: Option<String>,
    /// The first screenshot of it in dark colours.
    pub art_dark: Option<String>,
    /// A short clip of it at work.
    pub video: Option<String>,
    pub brand_color: Option<String>,
    pub developer: Option<String>,
    pub package: Option<String>,
}

impl From<&Entry> for CatalogApp {
    fn from(entry: &Entry) -> Self {
        Self {
            id: entry.id.clone(),
            kind: entry.kind,
            origin: entry.origin,
            name: entry.name.clone(),
            summary: entry.summary.clone(),
            icon: entry.icon.clone(),
            art: entry.art.clone(),
            art_dark: entry.art_dark.clone(),
            video: entry.video.clone(),
            brand_color: entry.brand_color.clone(),
            developer: entry
                .publisher
                .as_ref()
                .map(|publisher| publisher.name.clone()),
            package: entry.package.clone(),
        }
    }
}

#[derive(Deserialize)]
struct Listed {
    apps: Vec<Entry>,
    /// What the store shows first this week. The mirror has no such list.
    #[serde(default)]
    featured: Vec<String>,
}

#[derive(Clone, Copy)]
pub enum Collection {
    Popular,
    Updated,
}

/// The freedesktop categories each of Schelf's own categories gathers.
fn category_of(listed: &str) -> Option<&'static str> {
    Some(match listed.to_ascii_lowercase().as_str() {
        "office" | "productivity" => "office",
        "graphics" | "photography" => "graphics",
        "audiovideo" | "audio" | "video" | "music" => "audiovideo",
        "game" | "games" => "game",
        "development" => "development",
        "education" => "education",
        "science" => "science",
        "network" | "internet" => "network",
        "utility" | "utilities" => "utility",
        "system" => "system",
        _ => return None,
    })
}

pub struct Catalog {
    entries: Vec<Entry>,
    featured: Vec<String>,
}

impl Catalog {
    fn merge(store: Listed, flathub: Vec<Entry>) -> Self {
        let mut seen = HashSet::new();
        let mut entries = Vec::new();
        for (origin, list) in [(Origin::Schelf, store.apps), (Origin::Flathub, flathub)] {
            for mut entry in list {
                entry.origin = origin;
                if entry.runs_here() && seen.insert(entry.id.to_lowercase()) {
                    entries.push(entry);
                }
            }
        }
        let on_flathub: HashSet<String> = entries
            .iter()
            .filter(|entry| entry.origin == Origin::Flathub)
            .map(|entry| entry.name.to_lowercase())
            .collect();
        for entry in fedora::apps() {
            if !on_flathub.contains(&entry.name.to_lowercase())
                && entry.runs_here()
                && seen.insert(entry.id.to_lowercase())
            {
                entries.push(entry.clone());
            }
        }
        Self {
            entries,
            featured: store.featured,
        }
    }

    pub fn find(&self, id: &str) -> Option<&Entry> {
        self.entries
            .iter()
            .find(|entry| entry.id.eq_ignore_ascii_case(id))
    }

    pub fn entries(&self) -> &[Entry] {
        &self.entries
    }

    fn apps(&self) -> impl Iterator<Item = &Entry> {
        self.entries.iter().filter(|entry| entry.kind == Kind::App)
    }

    pub fn category(&self, category: &str) -> Vec<CatalogApp> {
        self.apps()
            .filter(|entry| entry.in_category(category))
            .map(CatalogApp::from)
            .collect()
    }

    /// The apps of a collection in its order, all of them or the first `limit`.
    pub fn collection(&self, collection: Collection, limit: Option<usize>) -> Vec<CatalogApp> {
        self.ordered(collection, limit)
            .into_iter()
            .map(CatalogApp::from)
            .collect()
    }

    fn ordered(&self, collection: Collection, limit: Option<usize>) -> Vec<&Entry> {
        let order = |a: &&Entry, b: &&Entry| match collection {
            Collection::Popular => (a.origin, b.installs).cmp(&(b.origin, a.installs)),
            Collection::Updated => (a.origin, &b.updated).cmp(&(b.origin, &a.updated)),
        };
        let mut apps: Vec<&Entry> = self.apps().collect();
        if let Some(limit) = limit.filter(|limit| (1..apps.len()).contains(limit)) {
            apps.select_nth_unstable_by(limit - 1, order);
            apps.truncate(limit);
        }
        apps.sort_by(order);
        apps
    }

    pub fn extensions(&self) -> Vec<CatalogApp> {
        self.entries
            .iter()
            .filter(|entry| entry.kind == Kind::Extension)
            .map(CatalogApp::from)
            .collect()
    }

    pub fn search(&self, query: &str) -> Vec<&Entry> {
        let needle = query.trim().to_lowercase();
        if needle.chars().count() < SHORTEST_QUERY {
            return Vec::new();
        }
        let mut found: Vec<(Match, &Entry)> = self
            .entries
            .iter()
            .filter_map(|entry| Some((Match::of(entry, &needle)?, entry)))
            .collect();
        found.sort_by_key(|(found, entry)| found.order(entry));
        found.into_iter().map(|(_, entry)| entry).collect()
    }
}

/// How well an entry's name, summary or keywords match what was searched for,
/// best first. `Similar` is a match only the store's typo-forgiving search found.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub enum Match {
    Exact,
    Starts,
    WordStarts,
    Contains,
    Related,
    Similar,
}

impl Match {
    pub fn of(entry: &Entry, needle: &str) -> Option<Self> {
        let name = entry.name.to_lowercase();
        let last = entry
            .id
            .rsplit('.')
            .next()
            .unwrap_or_default()
            .to_lowercase();
        if name == needle || last == needle || entry.id.eq_ignore_ascii_case(needle) {
            Some(Self::Exact)
        } else if name.starts_with(needle) {
            Some(Self::Starts)
        } else if name
            .split(|letter: char| !letter.is_alphanumeric())
            .any(|word| word.starts_with(needle))
        {
            Some(Self::WordStarts)
        } else if name.contains(needle) {
            Some(Self::Contains)
        } else if entry.summary.to_lowercase().contains(needle)
            || entry
                .keywords
                .iter()
                .any(|word| word.to_lowercase().contains(needle))
        {
            Some(Self::Related)
        } else {
            None
        }
    }

    /// Better matches first; among equal ones, apps from schelf.store before
    /// mirrored ones, then the most installed.
    pub fn order(self, entry: &Entry) -> (Self, Origin, u64) {
        (self, entry.origin, u64::MAX - entry.installs)
    }
}

fn list(document: &str, age: Age) -> Result<Listed, String> {
    let bytes = signed::fetch(document, age)?;
    serde_json::from_slice(&bytes).map_err(|error| error.to_string())
}

/// A mirror the store hasn't published yet has nothing in it.
fn mirror(document: &str, age: Age) -> Result<Vec<Entry>, String> {
    match list(document, age) {
        Err(error) if error == missing() => Ok(Vec::new()),
        listed => listed.map(|listed| listed.apps),
    }
}

/// Loads the catalog one at a time, so searches that start together don't
/// each fetch it and write it to disk over each other.
fn load(age: Age) -> Result<Arc<Catalog>, String> {
    let _loading = LOADING
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    fetch(age)
}

fn fetch(age: Age) -> Result<Arc<Catalog>, String> {
    let (store, flathub) = std::thread::scope(|scope| {
        let flathub = scope.spawn(|| mirror(FLATHUB, age));
        scope.spawn(fedora::apps);
        let store = list(STORE, age);
        let join = |worker: std::thread::ScopedJoinHandle<'_, _>| {
            worker
                .join()
                .unwrap_or_else(|panic| std::panic::resume_unwind(panic))
        };
        (store, join(flathub))
    });
    let catalog = Arc::new(Catalog::merge(store?, flathub?));
    *CURRENT
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(catalog.clone());
    Ok(catalog)
}

/// The catalog as last loaded, read from disk or schelf.store when there's none yet.
pub fn current() -> Result<Arc<Catalog>, String> {
    let loaded = || {
        CURRENT
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    };
    if let Some(catalog) = loaded() {
        return Ok(catalog);
    }
    let _loading = LOADING
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    match loaded() {
        Some(catalog) => Ok(catalog),
        None => fetch(Age::Within(FRESH)),
    }
}

/// Asks schelf.store whether the catalog changed, as Schelf does when it opens
/// and every six hours after.
pub fn refresh() -> Result<Arc<Catalog>, String> {
    load(Age::Current)
}
