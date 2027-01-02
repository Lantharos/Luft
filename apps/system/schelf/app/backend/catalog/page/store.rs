use gio::glib::DateTime;
use schelf_core::operations::Job;
use schelf_core::store;
use schelf_core::store::catalog::{CatalogApp, Origin};
use schelf_core::store::install::Consent;

use super::{Page, Product};
use crate::text::markdown;

fn milliseconds(date: &str) -> Option<i64> {
    Some(DateTime::from_iso8601(date, None).ok()?.to_unix() * 1000)
}

/// An app on schelf.store.
pub fn read(id: &str) -> Result<Page, String> {
    let details = store::details(id)?;
    let sandboxed = details.access.is_some() || details.extension.is_some();
    let job = details
        .installer
        .and(details.version.clone())
        .map(|version| Job::InstallStore {
            id: id.to_owned(),
            consent: Consent {
                version,
                permissions: details.declared.clone(),
                extension: details.extension.clone(),
                full_access: !sandboxed,
            },
        });
    let developer = Some(details.developer).filter(|name| !name.is_empty());
    let product = Product {
        description: markdown(&details.description),
        notes: markdown(&details.notes),
        verified: details.verified,
        license: details.license,
        homepage: details.homepage,
        screenshots: details.screenshots,
        full_access: details.installer.is_some() && !sandboxed,
        access: details.access,
        extension: details.extension,
        in_shell: details.in_shell,
        reason: details.declared.and_then(|declared| declared.unsandboxed),
        size: details.size,
        version: details.version,
        published: details.published.as_deref().and_then(milliseconds),
        provenance: details.provenance,
        replaced_by: details.replaced_by,
        withdrawn: details.withdrawn,
        channel: Some(details.channel),
        ended_channel: details.ended_channel,
        release_channel: details.release_channel,
        choice: Some(details.choice),
        choices: details.choices,
        invited: details.invited,
        luft: details.luft,
        needs_luft: details.needs_luft,
        needs_review: details.needs_review,
        download: details.download.map(|file| file.url),
        listing: Some(CatalogApp {
            id: details.id,
            kind: details.kind,
            origin: Origin::Schelf,
            name: details.name,
            summary: details.summary,
            icon: details.icon,
            art: None,
            art_dark: None,
            video: None,
            brand_color: None,
            developer: developer.clone(),
            package: None,
        }),
        developer,
        ..Product::default()
    };
    Ok((product, job))
}
