use schelf_core::catalog::flathub;
use schelf_core::operations::Job;
use schelf_core::store::listing::Screenshot;

use super::{Page, Product};
use crate::text::html;

/// How wide the pictures of an app are on its page.
const WIDTH: u32 = 752;

pub fn read(id: &str) -> Result<Page, String> {
    let app = flathub::app(id)?;
    let summary = flathub::summary(id)?;
    let release = app.release();
    let product = Product {
        description: html(&app.description),
        notes: release
            .and_then(|release| release.description.as_deref())
            .map(html)
            .unwrap_or_default(),
        version: release.and_then(|release| release.version.clone()),
        published: release.and_then(|release| release.published()),
        verified: app.verified(),
        verified_as: app
            .verified_as()
            .filter(|_| app.verified())
            .map(str::to_owned),
        screenshots: app
            .screenshots
            .iter()
            .filter_map(|screenshot| {
                Some(Screenshot {
                    url: screenshot.closest(WIDTH)?.src.clone(),
                    caption: screenshot.caption.clone(),
                    scheme: None,
                })
            })
            .collect(),
        access: summary.permissions(),
        size: Some(summary.download_size),
        disk: Some(summary.installed_size),
        developer: app.developer_name,
        license: app.project_license,
        homepage: app.urls.homepage,
        ..Product::default()
    };
    Ok((product, Some(Job::InstallFlathub { id: id.to_owned() })))
}
