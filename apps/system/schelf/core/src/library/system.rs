use luft_dbus::runtime::block_on;
use luft_software::system::packager;
use luft_software::system::system_packages::{self, SystemPackages};

use super::{InstalledApp, PackageService, Source};
use crate::host;

fn app(name: &str, packages: &SystemPackages) -> InstalledApp {
    let merged = packages.package(name);
    let services = merged
        .map(|package| {
            package
                .units
                .iter()
                .filter(|unit| packages.services.contains(unit))
                .map(|unit| PackageService {
                    unit: unit.clone(),
                    on: !packages.services_off.contains(unit),
                })
                .collect()
        })
        .unwrap_or_default();
    InstalledApp {
        key: format!("system/{name}"),
        source: Source::System,
        id: name.to_owned(),
        desktop: merged.and_then(|package| package.apps.first().cloned()),
        other_desktops: merged
            .into_iter()
            .flat_map(|package| package.apps.iter().skip(1))
            .cloned()
            .collect(),
        name: name.to_owned(),
        summary: merged
            .map(|package| package.summary.clone())
            .or_else(|| packages.left_out.get(name).cloned()),
        icon: None,
        version: merged.map(|package| package.version.clone()),
        size: 0,
        origin: merged.map_or_else(
            || "Fedora".to_owned(),
            |package| packages.origin_of(&package.origin),
        ),
        installation: None,
        reference: None,
        package: Some(name.to_owned()),
        path: None,
        commands: merged
            .map(|package| package.commands.clone())
            .unwrap_or_default(),
        services,
        listing: None,
    }
}

/// Why this computer can't have system packages or extensions, if it runs Luft and can't.
pub fn unavailable() -> Option<String> {
    host::luft().then(packager)?.err()
}

pub fn installed() -> Vec<InstalledApp> {
    let packages = block_on(system_packages::list())
        .inspect_err(|error| eprintln!("Listing the system packages: {error}"))
        .unwrap_or_default();
    packages
        .requested
        .iter()
        .map(|name| app(name, &packages))
        .collect()
}
