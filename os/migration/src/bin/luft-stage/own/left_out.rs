use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use anyhow::Result;
use luft_storage::{PROTECTED, protected};

use super::services::Services;
use super::{Image, entries, from_packages};
use crate::settings::FILES;

const SETTINGS: &str = "/etc";
/// What system packages bring to `/etc`, as they came.
const DEFAULTS: &str = "/usr/share/factory/etc";
/// The drives, which come along on their own, and what an earlier version of Luft had in `/etc` or
/// the computer makes there.
const UNNAMED: [&str; 5] = ["colord", "fstab", "nvidia", "passim.conf", "plymouth"];
const LOCAL: &str = "/usr/local";
/// What's read from `/usr/local` while the computer starts, before the encrypted volume is open.
const TOO_EARLY: [&str; 9] = [
    "lib/binfmt.d",
    "lib/environment.d",
    "lib/modprobe.d",
    "lib/modules-load.d",
    "lib/sysctl.d",
    "lib/tmpfiles.d",
    "lib/udev",
    "share/dbus-1/system.d",
    "share/polkit-1",
];
/// What the computer makes itself, and what moves along.
const NOT_THEIRS: [&str; 2] = ["ld.so.cache", "NetworkManager/system-connections"];

fn changed(path: &Path, original: &Path) -> io::Result<bool> {
    match original.symlink_metadata() {
        Ok(info) if info.is_file() && info.len() == path.symlink_metadata()?.len() => {
            Ok(fs::read(path)? != fs::read(original)?)
        }
        Ok(_) => Ok(true),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(true),
        Err(error) => Err(error),
    }
}

fn search(path: PathBuf, settings: &Path, image: &Path, found: &mut Vec<String>) -> io::Result<()> {
    let inside = path.strip_prefix(settings).unwrap_or(&path);
    if NOT_THEIRS.iter().any(|name| inside == Path::new(name))
        || protected(&Path::new(SETTINGS).join(inside)).is_none()
    {
        return Ok(());
    }
    let info = match path.symlink_metadata() {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
        info => info?,
    };
    if info.is_dir() {
        for entry in entries(&path)? {
            search(entry, settings, image, found)?;
        }
    } else if info.is_file() && changed(&path, &image.join(inside))? {
        found.push(Path::new(SETTINGS).join(inside).display().to_string());
    }
    Ok(())
}

fn changed_in(
    path: &Path,
    settings: &Path,
    defaults: &Path,
    found: &mut Vec<String>,
) -> io::Result<()> {
    let info = path.symlink_metadata()?;
    let inside = path.strip_prefix(settings).unwrap_or(path);
    if info.is_dir() {
        for entry in entries(path)? {
            changed_in(&entry, settings, defaults, found)?;
        }
    } else if info.is_file() && changed(path, &defaults.join(inside))? {
        found.push(Path::new(SETTINGS).join(inside).display().to_string());
    }
    Ok(())
}

fn differing(settings: &Path, image: &Path) -> io::Result<Vec<String>> {
    let mut found = Vec::new();
    for name in PROTECTED {
        search(settings.join(name), settings, image, &mut found)?;
    }
    found.sort();
    Ok(found)
}

fn holds_files(path: &Path) -> io::Result<bool> {
    if !path.symlink_metadata()?.is_dir() {
        return Ok(true);
    }
    for entry in entries(path)? {
        if holds_files(&entry)? {
            return Ok(true);
        }
    }
    Ok(false)
}

/// What the image has no name for in `settings`: whole folders someone added, and the settings of
/// system packages that aren't as the package in `defaults` has them.
fn added(
    settings: &Path,
    image: &Path,
    defaults: &Path,
    packages: &BTreeSet<PathBuf>,
) -> io::Result<Vec<String>> {
    let mut found = Vec::new();
    for path in entries(settings)? {
        let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };
        let shown = Path::new(SETTINGS).join(name);
        if name.starts_with('.')
            || name.ends_with('-')
            || UNNAMED.contains(&name)
            || FILES.iter().any(|file| Path::new(file).starts_with(name))
            || protected(&shown).is_some()
            || image.join(name).symlink_metadata().is_ok()
        {
            continue;
        }
        if defaults.join(name).symlink_metadata().is_ok() {
            changed_in(&path, settings, defaults, &mut found)?;
        } else if !packages.contains(&shown) && holds_files(&path)? {
            found.push(shown.display().to_string());
        }
    }
    Ok(found)
}

/// What the new system doesn't use: files in `/etc` that aren't as the running one came with them,
/// and what would have to be in `/usr/local` before the encrypted volume is open.
pub(in super::super) fn list() -> Result<Vec<String>> {
    let system = Image::open()?;
    let image = system.path().join("etc");
    let settings = Path::new(SETTINGS);
    let var = Path::new("/var");
    let services = Services::find(settings, &system.path(), var)?;
    let brought: BTreeSet<_> = services
        .files
        .iter()
        .map(|unit| format!("/etc/systemd/system/{}", unit.display()))
        .collect();
    let mut files = differing(settings, &image)?;
    files.retain(|file| !brought.contains(file));
    files.extend(added(
        settings,
        &image,
        Path::new(DEFAULTS),
        &from_packages(var)?,
    )?);
    for name in TOO_EARLY {
        let folder = Path::new(LOCAL).join(name);
        if folder.is_dir() && holds_files(&folder)? {
            files.push(folder.display().to_string());
        }
    }
    files.sort();
    for file in &files {
        println!("The new system doesn't use {file}");
    }
    Ok(files)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_what_someone_added_or_changed() {
        let [settings, image] = [(); 2].map(|()| tempfile::tempdir().unwrap());
        for folder in [settings.path(), image.path()] {
            fs::create_dir_all(folder.join("udev/rules.d")).unwrap();
            fs::create_dir_all(folder.join("pki/tls/certs")).unwrap();
            fs::write(folder.join("sudoers"), "root ALL=(ALL) ALL\n").unwrap();
            fs::write(folder.join("crontab"), "SHELL=/bin/sh").unwrap();
        }
        let write = |name: &str| fs::write(settings.path().join(name), "own").unwrap();
        for name in ["udev/rules.d/60-own.rules", "sudoers", "ld.so.cache"] {
            write(name);
        }
        for name in ["pki/tls/certs/own.pem", "hosts"] {
            write(name);
        }
        assert_eq!(
            differing(settings.path(), image.path()).unwrap(),
            ["/etc/sudoers", "/etc/udev/rules.d/60-own.rules"]
        );
    }

    #[test]
    fn finds_settings_of_services_the_new_system_starts_without() {
        let [settings, image, defaults] = [(); 3].map(|()| tempfile::tempdir().unwrap());
        for name in ["my-server", "mosquitto", "docker", "cups"] {
            fs::create_dir_all(settings.path().join(name)).unwrap();
        }
        fs::create_dir_all(defaults.path().join("mosquitto")).unwrap();
        fs::create_dir_all(image.path().join("cups")).unwrap();
        for (name, text) in [
            ("my-server/config", "own"),
            ("mosquitto/mosquitto.conf", "own"),
            ("mosquitto/acl", "default"),
            ("cups/own.conf", "own"),
            ("hostname", "computer"),
            ("fstab", "drives"),
        ] {
            fs::write(settings.path().join(name), text).unwrap();
        }
        for name in ["mosquitto.conf", "acl"] {
            fs::write(defaults.path().join("mosquitto").join(name), "default").unwrap();
        }
        assert_eq!(
            added(
                settings.path(),
                image.path(),
                defaults.path(),
                &BTreeSet::new()
            )
            .unwrap(),
            ["/etc/mosquitto/mosquitto.conf", "/etc/my-server"]
        );
    }
}
