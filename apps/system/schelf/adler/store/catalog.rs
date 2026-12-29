use luft_software::system::catalog::Repositories;
use schelf_core::catalog::{fedora, flathub};
use schelf_core::operations::Job;
use schelf_core::store::{
    self,
    catalog::{self, CatalogApp, Collection, Origin},
    install::Consent,
};
use serde_json::{Value, json};

use super::operations::{Jobs, Plan};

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

pub fn discover() -> Result<Value, String> {
    let entries = catalog::current()?;
    let first = |list| entries.collection(list, Some(18));
    Ok(json!({"popular":first(Collection::Popular),"updated":first(Collection::Updated)}))
}

pub fn packages(out: crate::Sender) -> impl Fn(String) {
    let (tx, rx) = std::sync::mpsc::channel::<String>();
    std::thread::spawn(move || {
        while let Ok(query) = rx.recv() {
            let query = rx.try_iter().last().unwrap_or(query);
            if query.chars().count() < 2 {
                continue;
            }
            let mut reply = super::result(schelf_core::catalog::packages::search(&query));
            reply["query"] = json!(query);
            out.send("schelf.packages", &reply);
        }
    });
    move |query| {
        let _ = tx.send(query);
    }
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
    Ok((json!(product), job))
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
            Some(json!({"url":best["src"].as_str()?}))
        })
        .collect();
    let mut details = json!({
        "description": page["description"],
        "developer": page["developer_name"],
        "license": page["project_license"],
        "homepage": page["urls"]["homepage"],
        "screenshots": images,
        "access": summary["metadata"]["permissions"],
        "size": summary["download_size"],
        "disk": summary["installed_size"]
    });
    if let Some(release) = release {
        details["version"] = release["version"].clone();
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
        json!({"added":added,"disk":info.size,"description":info.description,"license":info.license,"version":info.version,"homepage":info.homepage,"size":info.download}),
        Some(Job::InstallSystemPackages {
            packages: vec![info.package],
        }),
    ))
}

pub fn detail(id: &str, sequence: u64, jobs: &mut Jobs) -> Result<Value, String> {
    let key = format!("install/{sequence}");
    jobs.retain(|key, _| !key.starts_with("install/"));
    let entry = if id.starts_with("package/") {
        None
    } else {
        store::entry(id)?
    };
    let (mut page, job) = resolve(id, entry)?;
    if let Some(job) = job {
        page["plan"] = json!(key);
        jobs.insert(key, Plan { job, key: None });
    }
    Ok(page)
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

pub struct Alternative {
    pub page: Value,
    pub key: String,
    pub plan: Plan,
}

fn alternative(key: String, id: &str) -> Option<Alternative> {
    let listing = store::entry(id).ok()??;
    if listing.origin == Origin::Fedora {
        return None;
    }
    let (mut page, job) = resolve(id, Some(listing)).ok()?;
    page["plan"] = json!(key);
    Some(Alternative {
        page,
        key,
        plan: Plan {
            job: job?,
            key: None,
        },
    })
}

pub fn alternatives(ready: impl Fn(Alternative) + Send + 'static) -> impl Fn(String, String) {
    let (tx, rx) = std::sync::mpsc::channel::<(String, String)>();
    std::thread::spawn(move || {
        while let Ok(input) = rx.recv() {
            let (key, id) = rx.try_iter().last().unwrap_or(input);
            if let Some(option) = alternative(key, &id) {
                ready(option);
            }
        }
    });
    move |key, id| {
        let _ = tx.send((key, id));
    }
}
