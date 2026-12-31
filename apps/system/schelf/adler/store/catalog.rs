use luft_native::text::{html, markdown, plain};
use luft_software::system::catalog::Repositories;
use schelf_core::catalog::{fedora, flathub};
use schelf_core::library::InstalledApp;
use schelf_core::operations::Job;
use schelf_core::store::{
    self,
    catalog::{self, CatalogApp, Collection, Front, Origin},
    install::Consent,
};
use serde_json::{Value, json};

pub fn browse(section: &str, query: &str) -> Result<Vec<CatalogApp>, String> {
    let listings = catalog::current()?;
    Ok(if !query.is_empty() {
        listings
            .search(query)
            .into_iter()
            .take(120)
            .map(CatalogApp::from)
            .collect()
    } else {
        match section {
            "apps" | "popular" => listings.collection(Collection::Popular, None),
            "updated" => listings.collection(Collection::Updated, None),
            "extensions" => listings.extensions(),
            category => listings.category(category),
        }
    })
}

/// The first page, for a computer with these apps.
pub fn front(apps: &[InstalledApp]) -> Result<Front, String> {
    let ids = apps
        .iter()
        .flat_map(|app| [Some(&app.id), app.listing.as_ref()])
        .flatten()
        .map(|id| id.to_lowercase())
        .collect();
    Ok(catalog::current()?.front(&ids))
}

fn store_page(id: &str) -> Result<(Value, Option<Job>), String> {
    let product = store::details(id)?;
    let job = product
        .installer
        .and(product.version.clone())
        .map(|version| Job::InstallStore {
            id: id.into(),
            consent: Consent {
                version,
                permissions: product.declared.clone(),
                extension: product.extension.clone(),
                full_access: product.extension.is_none() && product.access.is_none(),
            },
        });
    let mut page = json!(product);
    page["description"] = json!(markdown(&product.description));
    page["notes"] = json!(markdown(&product.notes));
    Ok((page, job))
}

/// Who Flathub checked an app comes from, such as its website.
fn verified(metadata: &Value) -> Option<Value> {
    let known = |name| &metadata[format!("flathub::verification::{name}")];
    if *known("verified") != true && *known("verified") != "true" {
        return None;
    }
    Some(
        [known("website"), known("login_name")]
            .into_iter()
            .find(|by| by.is_string())
            .cloned()
            .unwrap_or(json!(true)),
    )
}

fn mirror(id: &str) -> Result<(Value, Option<Job>), String> {
    let page = flathub::appstream(id)?.read::<Value>()?;
    let summary = flathub::summary(id)?.read::<Value>()?;
    let release = page["releases"].as_array().and_then(|releases| {
        releases
            .iter()
            .find(|release| release["type"] != "development")
            .or_else(|| releases.first())
    });
    let images: Vec<_> = page["screenshots"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|shot| {
            let best = shot["sizes"].as_array()?.iter().min_by_key(|size| {
                size["width"]
                    .as_str()
                    .and_then(|w| w.parse::<i32>().ok())
                    .unwrap_or(0)
                    .abs_diff(752)
            })?;
            Some(json!({"url":best["src"].as_str()?, "caption":shot["caption"]}))
        })
        .collect();
    let mut details = json!({
        "description": html(page["description"].as_str().unwrap_or_default()),
        "developer": page["developer_name"],
        "verified": verified(&page["metadata"]),
        "license": page["project_license"],
        "homepage": page["urls"]["homepage"],
        "screenshots": images,
        "access": summary["metadata"]["permissions"],
        "size": summary["download_size"],
        "disk": summary["installed_size"]
    });
    if let Some(release) = release {
        details["version"] = release["version"].clone();
        details["notes"] = json!(html(release["description"].as_str().unwrap_or_default()));
        details["published"] = release["timestamp"]
            .as_str()
            .and_then(|text| text.parse::<i64>().ok())
            .or_else(|| release["timestamp"].as_i64())
            .and_then(|seconds| seconds.checked_mul(1000))
            .into();
    }
    Ok((details, Some(Job::InstallFlathub { id: id.into() })))
}

fn package(name: &str) -> Result<(Value, Option<Job>), String> {
    if name.is_empty()
        || name.starts_with('-')
        || !name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._+-".contains(&c))
    {
        return Err(luft_software::http::missing());
    }
    let (info, added) = match fedora::details(Repositories::Fedora, name)? {
        Some(info) => (info, false),
        None => (
            fedora::details(Repositories::Added, name)?.ok_or_else(luft_software::http::missing)?,
            true,
        ),
    };
    Ok((
        json!({"added":added,"disk":info.size,"description":plain(&info.description),"license":info.license,"version":info.version,"homepage":info.homepage,"size":info.download}),
        Some(Job::InstallSystemPackages {
            packages: vec![info.package],
        }),
    ))
}

pub fn detail(id: &str) -> Result<(Value, Option<Job>), String> {
    let entry = if id.starts_with("package/") {
        None
    } else {
        store::entry(id)?
    };
    resolve(id, entry)
}

fn resolve(id: &str, entry: Option<CatalogApp>) -> Result<(Value, Option<Job>), String> {
    let (mut page, job) = match entry.as_ref() {
        None if id.starts_with("package/") => package(&id[8..])?,
        Some(entry) if entry.origin == Origin::Flathub => mirror(id)?,
        Some(entry) if entry.origin == Origin::Fedora => {
            package(entry.package.as_deref().unwrap_or(id))?
        }
        _ => store_page(id)?,
    };
    if let Some(entry) = entry {
        page["listing"] = json!(entry);
    }
    Ok((page, job))
}

/// The same app from a store that keeps it up to date, for a file someone opened.
pub fn alternative(id: &str) -> Option<(Value, Job)> {
    let listing = store::entry(id).ok()??;
    if listing.origin == Origin::Fedora {
        return None;
    }
    let (page, job) = resolve(id, Some(listing)).ok()?;
    Some((page, job?))
}
