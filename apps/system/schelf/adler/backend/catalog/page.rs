mod flathub;
mod packages;
mod store;

use adler::Type;
use luft_software::apps::flatpak::Permissions;
use schelf_core::operations::Job;
use schelf_core::store::catalog::{CatalogApp, Origin};
use schelf_core::store::entry;
use schelf_core::store::listing::{ExtensionAccess, Provenance, ReplacedBy, Screenshot};
use serde::Serialize;

use crate::text::Block;

const PACKAGE: &str = "package/";

/// An app's page, as far as its store tells.
#[derive(Serialize, Type, Default)]
#[serde(rename_all = "camelCase")]
pub struct Product {
    /// How its store lists it, unless it's a package from a source that was added.
    pub listing: Option<CatalogApp>,
    /// What installs it, when it can be installed here.
    pub plan: Option<String>,
    pub description: Vec<Block>,
    /// What's new in this version.
    pub notes: Vec<Block>,
    pub developer: Option<String>,
    /// Whether its store checked who made it.
    pub verified: bool,
    /// Who its store checked it comes from, such as a website.
    pub verified_as: Option<String>,
    pub license: Option<String>,
    pub homepage: Option<String>,
    pub screenshots: Vec<Screenshot>,
    /// What its sandbox opens to it.
    pub access: Option<Permissions>,
    pub extension: Option<ExtensionAccess>,
    /// Whether the extension runs inside Luft instead of in a sandbox.
    pub in_shell: bool,
    /// Whether it runs without a sandbox.
    pub full_access: bool,
    /// Why it says it needs full access.
    pub reason: Option<String>,
    /// Whether it's from a source of system packages that was added.
    pub added: bool,
    /// How much there is to download.
    pub size: Option<u64>,
    /// How much room it takes once it's installed.
    pub disk: Option<u64>,
    pub version: Option<String>,
    /// When this version came out, in milliseconds since 1970.
    pub published: Option<i64>,
    pub provenance: Option<Provenance>,
    pub replaced_by: Option<ReplacedBy>,
    /// Whether its publisher took it off the store.
    pub withdrawn: bool,
    /// The channel its releases come from.
    pub channel: Option<String>,
    /// The channel that ended and led to `channel`.
    pub ended_channel: Option<String>,
    /// The channel this version is from.
    pub release_channel: Option<String>,
    /// What's picked out of `choices`.
    pub choice: Option<String>,
    pub choices: Vec<String>,
    /// The channels among `choices` one has to be invited to.
    pub invited: Vec<String>,
    /// The oldest version of Luft it runs on.
    pub luft: Option<String>,
    /// The version of Luft its newest release needs, when this one is older.
    pub needs_luft: Option<String>,
    /// What the extension asks for that its store has to review first.
    pub needs_review: Vec<String>,
    /// A file to download, for an app that can't be installed here.
    pub download: Option<String>,
}

pub type Page = (Product, Option<Job>);

pub fn read(id: &str) -> Result<Page, String> {
    match id.strip_prefix(PACKAGE) {
        Some(name) => packages::read(name),
        None => listed(id, entry(id)?),
    }
}

fn listed(id: &str, entry: Option<CatalogApp>) -> Result<Page, String> {
    let (mut product, job) = match &entry {
        Some(CatalogApp {
            origin: Origin::Flathub,
            ..
        }) => flathub::read(id)?,
        Some(CatalogApp {
            origin: Origin::Fedora,
            package,
            ..
        }) => packages::read(package.as_deref().unwrap_or(id))?,
        _ => store::read(id)?,
    };
    product.listing = entry.or(product.listing);
    Ok((product, job))
}

pub fn alternative(id: &str) -> Option<(Product, Job)> {
    let entry = entry(id).ok()??;
    if entry.origin == Origin::Fedora {
        return None;
    }
    let (product, job) = listed(id, Some(entry)).ok()?;
    Some((product, job?))
}
