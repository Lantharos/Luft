pub mod page;

use std::sync::Arc;

use adler::{App, State, Type, blocking, command};
use luft_dbus::runtime;
use luft_software::system::system_packages;
use schelf_core::library::Source;
use schelf_core::operations::Job;
use schelf_core::store;
use schelf_core::store::catalog::{self, CatalogApp, Collection, Front};
use schelf_core::store::listing::channel;
use serde::Serialize;

use super::library::{self, Library};
use super::queue::plans::Plans;
use super::{account, preview};
use page::Product;

const MOST_FOUND: usize = 120;
const SHOWN: usize = 36;

/// What the first page shows, going by what's installed.
#[command]
pub async fn discover(library: State<Library>) -> Result<Front, String> {
    let apps = library.apps();
    blocking(move || {
        let ids = apps
            .iter()
            .flat_map(|app| [Some(&app.id), app.listing.as_ref()])
            .flatten()
            .map(|id| id.to_lowercase())
            .collect();
        Ok(catalog::current()?.front(&ids))
    })
    .await
}

/// A part of a longer list of apps.
#[derive(Serialize, Type)]
pub struct Listed {
    items: Vec<CatalogApp>,
    more: bool,
}

/// The apps of a section, or what a search in the whole store finds.
#[command]
pub async fn browse(
    section: String,
    query: Option<String>,
    limit: Option<usize>,
) -> Result<Listed, String> {
    blocking(move || {
        let listings = catalog::current()?;
        let mut items = match query.filter(|query| !query.is_empty()) {
            Some(query) => listings
                .search(&query)
                .into_iter()
                .take(MOST_FOUND)
                .map(CatalogApp::from)
                .collect(),
            None => match section.as_str() {
                "apps" | "popular" => listings.collection(Collection::Popular, None),
                "updated" => listings.collection(Collection::Updated, None),
                "extensions" => listings.extensions(),
                category => listings.category(category),
            },
        };
        let shown = limit.unwrap_or(SHOWN);
        let more = items.len() > shown;
        items.truncate(shown);
        Ok(Listed { items, more })
    })
    .await
}

/// Fetches what was pulled from the store, and its listings too if asked, and says whether there
/// are new listings.
#[command]
pub async fn refresh_catalog(app: App, listings: bool) -> bool {
    if preview::on() {
        return false;
    }
    let listed = blocking(move || {
        if listings {
            store::refresh().is_ok()
        } else {
            let _ = store::check_revocations();
            false
        }
    })
    .await;
    library::refresh(&app);
    listed
}

/// An app's page, from the store that lists it.
#[command]
pub async fn product(
    app: App,
    library: State<Library>,
    plans: State<Plans>,
    id: String,
) -> Result<Product, String> {
    let listing = id.clone();
    let (mut product, job) = blocking(move || page::read(&listing)).await?;
    if let Some(Job::InstallSystemPackages { packages }) = &job {
        prepare(&library, packages.clone());
    }
    product.plan = job.map(|job| plans.offer(&id, job));
    account::look_again(&app);
    Ok(product)
}

/// Has system packages someone looks at downloaded, so installing them starts right away.
fn prepare(library: &Library, packages: Vec<String>) {
    let apps: Arc<_> = library.apps();
    let installed = apps
        .iter()
        .any(|app| app.source == Source::System && packages.contains(&app.id));
    if !preview::on() && !installed {
        runtime::spawn(async move { system_packages::prepare(&packages).await });
    }
}

/// The page of the same app in a store that keeps it up to date, for a file someone opened.
pub async fn offered(app: &App, id: String) -> Option<Product> {
    let listing = id.clone();
    let (mut product, job) = blocking(move || page::alternative(&listing)).await?;
    product.plan = Some(app.state::<Plans>().offer(&id, job));
    Some(product)
}

/// Gets an app's releases from another channel from now on.
#[command]
pub async fn follow_channel(id: String, channel: String) -> Result<(), String> {
    preview::refuse()?;
    blocking(move || channel::follow(&id, &channel)).await
}
