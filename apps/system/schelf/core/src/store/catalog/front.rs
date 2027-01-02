use std::collections::{HashMap, HashSet};

use serde::Serialize;
use specta::Type;

use super::{Catalog, CatalogApp, Collection, Entry, Kind, Origin};

const FEATURED: usize = 5;
const SUGGESTED: usize = 3;
const DESKTOP: usize = 3;
const SHELF: usize = 5;

/// What the first page of the store shows. The store ranks what's featured;
/// the rest follows from what's on this computer, which stays here.
#[derive(Serialize, Type)]
pub struct Front {
    pub featured: Vec<CatalogApp>,
    /// Apps like the ones you have.
    pub suggested: Vec<CatalogApp>,
    pub popular: Vec<CatalogApp>,
    pub desktop: Vec<CatalogApp>,
    pub updated: Vec<CatalogApp>,
}

/// How much of what's installed shares a category with an entry, from 0 to 1.
struct Taste<'a> {
    categories: HashMap<&'a str, usize>,
    apps: usize,
}

impl<'a> Taste<'a> {
    fn of(installed: &[&'a Entry]) -> Self {
        let mut categories = HashMap::new();
        for category in installed.iter().flat_map(|entry| &entry.categories) {
            *categories.entry(category.as_str()).or_default() += 1;
        }
        Self {
            categories,
            apps: installed.len().max(1),
        }
    }

    fn share(&self, entry: &Entry) -> f64 {
        let most = entry
            .categories
            .iter()
            .filter_map(|category| self.categories.get(category.as_str()))
            .max();
        most.map_or(0.0, |count| *count as f64 / self.apps as f64)
    }

    fn score(&self, entry: &Entry) -> f64 {
        (entry.installs as f64 + 2.0).log2() * (1.0 + 2.0 * self.share(entry))
    }
}

impl Catalog {
    /// The first page, for a computer with the apps of these lowercase ids.
    pub fn front(&self, installed: &HashSet<String>) -> Front {
        let here = |entry: &Entry| installed.contains(&entry.id.to_lowercase());
        let mut ranked: Vec<&Entry> = self
            .featured
            .iter()
            .filter_map(|id| self.find(id))
            .collect();
        ranked.sort_by_key(|entry| here(entry));
        let featured = &ranked[..ranked.len().min(FEATURED)];
        let mut shown: HashSet<&str> = featured.iter().map(|entry| entry.id.as_str()).collect();

        let yours: Vec<&Entry> = self.apps().filter(|entry| here(entry)).collect();
        let taste = Taste::of(&yours);
        let mut suggested: Vec<&Entry> = self
            .apps()
            .filter(|entry| {
                entry.origin == Origin::Schelf
                    && entry.art.is_some()
                    && !here(entry)
                    && !shown.contains(entry.id.as_str())
            })
            .collect();
        suggested.sort_by(|a, b| taste.score(b).total_cmp(&taste.score(a)));
        suggested.truncate(SUGGESTED);

        let rank = |entry: &Entry| ranked.iter().position(|other| other.id == entry.id);
        let mut desktop: Vec<&Entry> = self
            .entries
            .iter()
            .filter(|entry| entry.kind == Kind::Extension && !shown.contains(entry.id.as_str()))
            .collect();
        desktop.sort_by_key(|entry| {
            let place = rank(entry).unwrap_or(usize::MAX);
            (here(entry), place, u64::MAX - entry.installs)
        });
        desktop.truncate(DESKTOP);

        let popular = self.ordered(Collection::Popular, Some(SHELF));
        shown.extend(
            suggested
                .iter()
                .chain(&popular)
                .map(|entry| entry.id.as_str()),
        );
        let updated = self
            .ordered(Collection::Updated, Some(shown.len() + SHELF))
            .into_iter()
            .filter(|entry| !shown.contains(entry.id.as_str()))
            .take(SHELF);

        Front {
            featured: listed(featured.iter().copied()),
            suggested: listed(suggested),
            desktop: listed(desktop),
            updated: listed(updated),
            popular: listed(popular),
        }
    }
}

fn listed<'a>(entries: impl IntoIterator<Item = &'a Entry>) -> Vec<CatalogApp> {
    entries.into_iter().map(CatalogApp::from).collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn entry(id: &str, category: &str, installs: u64) -> Entry {
        serde_json::from_value(json!({
            "id": id, "name": id, "icon": null, "art": "shot.webp", "publisher": null,
            "package": null, "updated": null, "categories": [category], "installs_30d": installs,
        }))
        .unwrap()
    }

    fn ids(apps: &[CatalogApp]) -> Vec<&str> {
        apps.iter().map(|app| app.id.as_str()).collect()
    }

    #[test]
    fn what_you_have_is_featured_last_and_shapes_what_is_suggested() {
        let catalog = Catalog {
            entries: vec![
                entry("Yours", "Audio", 900),
                entry("Featured", "Game", 10),
                entry("Popular", "Office", 400),
                entry("Alike", "Audio", 200),
            ],
            featured: vec!["Yours".into(), "Featured".into()],
        };
        let front = catalog.front(&HashSet::from(["yours".into()]));
        assert_eq!(ids(&front.featured), ["Featured", "Yours"]);
        assert_eq!(ids(&front.suggested), ["Alike", "Popular"]);
    }
}
