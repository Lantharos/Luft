use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

use super::{dynamic, encrypted};
use crate::build::declared;
use crate::state::manifest::Declared;
use luft_command::all;

const DROP_INS: &str = "/run/systemd/system";
/// Nothing is ever made here. A service held back for a folder asserts that it's there.
const ENCRYPTED: &str = "/run/luft/encrypted";

/// What a service unit and its name say about where it stores something.
pub struct Service {
    unit: String,
    text: String,
    /// The folders systemd makes for it.
    pub folders: BTreeSet<String>,
    /// Whether it runs as a user of its own each time.
    pub dynamic: bool,
    /// The folders named after it, or after the package it's from.
    pub named: BTreeSet<String>,
}

impl Service {
    pub fn read(unit: &str, package: Option<&str>, text: String) -> Self {
        let mut declared = Declared::default();
        let mut dynamic = false;
        for line in text.lines().map(str::trim) {
            declared::unit(line, &mut declared);
            if let Some(value) = line.strip_prefix("DynamicUser=") {
                dynamic = matches!(value.trim(), "yes" | "true" | "on" | "1");
            }
        }
        let mut named = Declared::default();
        if !dynamic {
            declared::conventional(package.into_iter().chain([unit]), &mut named);
        }
        Self {
            unit: unit.to_owned(),
            text,
            folders: declared.paths,
            dynamic,
            named: named.paths,
        }
    }

    /// The folders systemd makes for it, where they really are.
    pub fn made(&self) -> impl Iterator<Item = PathBuf> {
        self.folders.iter().filter_map(|path| {
            if self.dynamic {
                dynamic(path)
            } else {
                Some(path.into())
            }
        })
    }

    fn known(&self) -> impl Iterator<Item = PathBuf> {
        self.made().chain(self.named.iter().map(PathBuf::from))
    }

    fn stores_in(&self, folder: &Path) -> bool {
        self.known()
            .any(|path| path.starts_with(folder) || belongs(folder, &path))
            || self.mentions(&folder.to_string_lossy())
    }

    fn mentions(&self, folder: &str) -> bool {
        self.text.match_indices(folder).any(|(at, _)| {
            !self.text[at + folder.len()..]
                .starts_with(|next: char| next.is_alphanumeric() || "-_.".contains(next))
        })
    }

    fn has_folder(&self) -> bool {
        !self.folders.is_empty() || self.known().any(|path| encrypted(&path).is_dir())
    }
}

/// Whether `folder` is `of`, in it, or named after it, like `/var/lib/notes-cache`.
fn belongs(folder: &Path, of: &Path) -> bool {
    folder
        .to_string_lossy()
        .strip_prefix(&*of.to_string_lossy())
        .is_some_and(|rest| !rest.starts_with(char::is_alphanumeric))
}

/// The services that store something in `folder`. When none says so, it can be any that isn't
/// known to have a folder of its own.
fn users<'a>(services: &'a [Service], folder: &Path) -> Vec<&'a Service> {
    let known: Vec<&Service> = services
        .iter()
        .filter(|service| service.stores_in(folder))
        .collect();
    if known.is_empty() {
        services
            .iter()
            .filter(|service| !service.has_folder())
            .collect()
    } else {
        known
    }
}

fn refuse(service: &Service, folder: &Path) -> Result<()> {
    let folder = folder.display();
    let unit = &service.unit;
    eprintln!("{unit} can't start until {folder} is on the encrypted volume");
    let drop_ins = Path::new(DROP_INS).join(format!("{unit}.d"));
    fs::create_dir_all(&drop_ins)?;
    fs::write(
        drop_ins.join(format!("luft{}.conf", folder.to_string().replace('/', "-"))),
        format!(
            "[Unit]\nAssertPathExists={ENCRYPTED}{}\n",
            folder.to_string().replace('%', "%%")
        ),
    )
    .with_context(|| format!("Keeping {unit} from starting"))
}

/// Keeps the services that store something in these folders, which couldn't be mounted, from
/// starting and writing to the public partition until the next restart.
pub fn hold_back(services: &[Service], unmounted: &BTreeSet<PathBuf>) -> Result<()> {
    all(unmounted.iter().flat_map(|folder| {
        users(services, folder)
            .into_iter()
            .map(|service| refuse(service, folder))
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_services_a_folder_is_for() {
        let services = [
            ("notesd.service", Some("notes"), "ExecStart=notesd"),
            ("sync.service", None, "StateDirectory=sync/files"),
            (
                "ticker.service",
                None,
                "DynamicUser=yes\nStateDirectory=ticker",
            ),
            ("web.service", None, "ExecStart=web --root=/var/www"),
        ]
        .map(|(unit, package, text)| Service::read(unit, package, text.to_owned()));
        let units = |folder: &str| -> Vec<&str> {
            users(&services, Path::new(folder))
                .into_iter()
                .map(|service| service.unit.as_str())
                .collect()
        };
        assert_eq!(units("/var/lib/notes"), ["notesd.service"]);
        assert_eq!(units("/var/log/notesd"), ["notesd.service"]);
        assert_eq!(units("/var/lib/notes-cache"), ["notesd.service"]);
        assert_eq!(units("/var/lib/sync"), ["sync.service"]);
        assert_eq!(units("/var/lib/private/ticker"), ["ticker.service"]);
        assert_eq!(units("/var/www"), ["web.service"]);
        assert_eq!(units("/var/ww"), ["notesd.service", "web.service"]);
    }
}
