use luft_software::http::missing;
use luft_software::system::catalog::Repositories;
use schelf_core::catalog::fedora;
use schelf_core::operations::Job;

use super::{Page, Product};
use crate::text::plain;

fn is_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('-')
        && name
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"._+-".contains(&byte))
}

/// A system package, from Fedora or else from a source that was added.
pub fn read(name: &str) -> Result<Page, String> {
    if !is_name(name) {
        return Err(missing());
    }
    let (info, added) = match fedora::details(Repositories::Fedora, name)? {
        Some(info) => (info, false),
        None => {
            let info = fedora::details(Repositories::Added, name)?.ok_or_else(missing)?;
            (info, true)
        }
    };
    let product = Product {
        added,
        full_access: true,
        description: plain(&info.description),
        license: Some(info.license),
        version: Some(info.version),
        homepage: info.homepage,
        size: Some(info.download),
        disk: Some(info.size),
        ..Product::default()
    };
    let job = Job::InstallSystemPackages {
        packages: vec![info.package],
    };
    Ok((product, Some(job)))
}
