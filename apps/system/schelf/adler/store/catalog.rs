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
            "apps" => listings.collection(Collection::Popular, None),
            "extensions" => listings.extensions(),
            category => listings.category(category),
        }
    })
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
    Ok((
        json!({
            "description":page["description"],"developer":page["developer_name"],"license":page["project_license"],
            "homepage":page["urls"]["homepage"],"screenshots":images,"version":page["releases"][0]["version"],
            "access":summary["metadata"]["permissions"],"size":summary["download_size"]
        }),
        Some(Job::InstallFlathub { id: id.into() }),
    ))
}

fn package(name: &str) -> Result<(Value, Option<Job>), String> {
    let info =
        fedora::details(Repositories::Fedora, name)?.ok_or_else(luft_software::http::missing)?;
    Ok((
        json!({"description":info.description,"license":info.license,"version":info.version,"homepage":info.homepage,"size":info.download}),
        Some(Job::InstallSystemPackages {
            packages: vec![info.package],
        }),
    ))
}

pub fn detail(id: &str, sequence: u64, jobs: &mut Jobs) -> Result<Value, String> {
    let key = format!("install/{sequence}");
    jobs.retain(|key, _| !key.starts_with("install/"));
    let (mut page, job) = match store::entry(id)? {
        Some(entry) if entry.origin == Origin::Flathub => mirror(id)?,
        Some(entry) if entry.origin == Origin::Fedora => {
            package(entry.package.as_deref().unwrap_or(id))?
        }
        _ => store_page(id)?,
    };
    if let Some(job) = job {
        page["installable"] = json!(job.allowed_by(&luft_policy::Policy::load()));
        page["plan"] = json!(key);
        jobs.insert(key, Plan { job, key: None });
    }
    Ok(page)
}
