use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use anyhow::Result;

use super::services::Services;
use super::{Image, entries, from_packages};
use crate::settings::FILES;

const SETTINGS: &str = "/etc";
/// What system packages bring to `/etc`, as they came.
const DEFAULTS: &str = "/usr/share/factory/etc";
/// Accounts, drives and networks, which come along on their own, what the computer makes itself,
/// and what an earlier version of Luft had in `/etc`.
const UNNAMED: [&str; 23] = [
    ".pwd.lock",
    ".updated",
    "NetworkManager/system-connections",
    "colord",
    "cups/ssl",
    "cups/subscriptions.conf",
    "dconf/db/luft_policy",
    "foomatic/hashes.d",
    "fstab",
    "group",
    "gshadow",
    "kernel",
    "ld.so.cache",
    "nvidia",
    "passim.conf",
    "passwd",
    "pki/ca-trust/extracted",
    "plymouth",
    "printcap",
    "shadow",
    "subgid",
    "subuid",
    "unbound/root.key",
];
/// Copies that programs keep of what they changed, and the other half of a key.
const BESIDE: [&str; 3] = ["-", ".O", ".pub"];
const UNITS: &str = "systemd/system";
const LOCAL: &str = "/usr/local";
/// What's read from `/usr/local` while the computer starts, before the encrypted volume is open.
const TOO_EARLY: [&str; 10] = [
    "lib/binfmt.d",
    "lib/environment.d",
    "lib/modprobe.d",
    "lib/modules-load.d",
    "lib/sysctl.d",
    "lib/tmpfiles.d",
    "lib/udev",
    "share/dbus-1/system-services",
    "share/dbus-1/system.d",
    "share/polkit-1",
];

fn changed(path: &Path, original: &Path) -> io::Result<bool> {
    let info = original.symlink_metadata()?;
    Ok(!info.is_file()
        || info.len() != path.symlink_metadata()?.len()
        || fs::read(path)? != fs::read(original)?)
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

fn unnamed(inside: &Path) -> bool {
    UNNAMED
        .iter()
        .chain(&FILES)
        .any(|name| inside == Path::new(name))
        || inside
            .to_str()
            .is_none_or(|name| BESIDE.iter().any(|end| name.ends_with(end)))
}

/// Settings, and where the running system has them as they came.
struct Settings<'a> {
    folder: &'a Path,
    image: &'a Path,
    defaults: &'a Path,
    /// What system packages brought.
    packages: &'a BTreeSet<PathBuf>,
    services: &'a Services,
}

impl Settings<'_> {
    /// Adds the files at `path` that someone added or changed, and folders they added as a whole.
    fn search(&self, path: &Path, found: &mut Vec<String>) -> io::Result<()> {
        let inside = path.strip_prefix(self.folder).unwrap_or(path);
        let unit = inside.strip_prefix(UNITS).ok();
        if unnamed(inside) || unit.is_some_and(|unit| self.services.bring(unit)) {
            return Ok(());
        }
        let shown = Path::new(SETTINGS).join(inside);
        let original = [self.image, self.defaults]
            .map(|folder| folder.join(inside))
            .into_iter()
            .find(|original| original.symlink_metadata().is_ok());
        let packaged = self.packages.contains(&shown);
        let info = path.symlink_metadata()?;
        let theirs = if info.is_dir() {
            let carried = FILES.iter().any(|file| Path::new(file).starts_with(inside));
            if original.is_some() || packaged || carried {
                return entries(path)?
                    .iter()
                    .try_for_each(|entry| self.search(entry, found));
            }
            holds_files(path)?
        } else {
            match original {
                Some(original) => info.is_file() && changed(path, &original)?,
                None => !packaged && (info.is_file() || unit.is_some()),
            }
        };
        if theirs {
            found.push(shown.display().to_string());
        }
        Ok(())
    }
}

/// What the new system doesn't use: what in `/etc` isn't as the running one came with it, and what
/// would have to be in `/usr/local` before the encrypted volume is open.
pub(in super::super) fn list() -> Result<Vec<String>> {
    let system = Image::open()?;
    let folder = Path::new(SETTINGS);
    let var = Path::new("/var");
    let settings = Settings {
        folder,
        image: &system.path().join("etc"),
        defaults: Path::new(DEFAULTS),
        packages: &from_packages(var)?,
        services: &Services::find(folder, &system.path(), &system.path().join("etc"), var)?,
    };
    let mut files = Vec::new();
    for path in entries(folder)? {
        settings.search(&path, &mut files)?;
    }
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
        let [settings, image, defaults] = [(); 3].map(|()| tempfile::tempdir().unwrap());
        let write = |folder: &tempfile::TempDir, files: &[(&str, &str)]| {
            for (name, text) in files {
                let path = folder.path().join(name);
                fs::create_dir_all(path.parent().unwrap()).unwrap();
                fs::write(path, text).unwrap();
            }
        };
        let came = [
            ("sudoers", "root ALL=(ALL) ALL"),
            ("crontab", "SHELL=/bin/sh"),
            ("avahi/avahi-daemon.conf", "default"),
            ("udev/rules.d/60-luft.rules", "default"),
            ("passwd", "root"),
        ];
        write(&image, &came);
        write(&settings, &came);
        write(
            &defaults,
            &[
                ("mosquitto/acl", "default"),
                ("mosquitto/mosquitto.conf", "default"),
            ],
        );
        write(
            &settings,
            &[
                ("sudoers", "root ALL=(ALL) ALL\nown"),
                ("avahi/avahi-daemon.conf", "changed"),
                ("udev/rules.d/60-own.rules", "own"),
                ("udev/rules.d/70-package.rules", "default"),
                ("mosquitto/acl", "default"),
                ("mosquitto/mosquitto.conf", "own"),
                ("docker/daemon.json", "own"),
                ("my-server/keys/one", "own"),
                ("my-server/config", "own"),
                ("systemd/system/notes.service", "[Service]"),
                ("passwd", "root\nmira"),
                ("passwd-", "root"),
                ("X11/xorg.conf.d/00-keyboard.conf", "de"),
                ("ssh/ssh_host_ed25519_key", "own"),
                ("ssh/ssh_host_ed25519_key.pub", "own"),
            ],
        );
        fs::create_dir(image.path().join("ssh")).unwrap();
        fs::create_dir_all(image.path().join(UNITS)).unwrap();
        let link = settings.path().join("systemd/system/cups.service");
        std::os::unix::fs::symlink("/dev/null", link).unwrap();
        let mut services = Services::default();
        services.files.insert("notes.service".into());
        let settings = Settings {
            folder: settings.path(),
            image: image.path(),
            defaults: defaults.path(),
            packages: &["/etc/docker", "/etc/udev/rules.d/70-package.rules"]
                .map(PathBuf::from)
                .into(),
            services: &services,
        };
        let mut found = Vec::new();
        settings.search(settings.folder, &mut found).unwrap();
        found.sort();
        assert_eq!(
            found,
            [
                "/etc/avahi/avahi-daemon.conf",
                "/etc/docker/daemon.json",
                "/etc/mosquitto/mosquitto.conf",
                "/etc/my-server",
                "/etc/ssh/ssh_host_ed25519_key",
                "/etc/sudoers",
                "/etc/systemd/system/cups.service",
                "/etc/udev/rules.d/60-own.rules",
            ]
        );
    }
}
