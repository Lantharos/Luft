use std::fs;
use std::io::ErrorKind;
use std::os::unix::fs::DirBuilderExt;
use std::path::Path;

use anyhow::{Context, Result};

const DEPLOYMENTS: &str = "state/deploy";
/// Where the settings of the system from before stay for an administrator.
const SETTINGS: &str = "earlier/etc";
const PASSWORDS: [&str; 4] = ["shadow", "shadow-", "gshadow", "gshadow-"];

/// What only the system from before used, on the volume that keeps the computer's files.
pub const EARLIER: [&str; 5] = [
    "composefs",
    "ostree",
    DEPLOYMENTS,
    "state/os/default/var/cache",
    "state/os/default/var/swap",
];
const LEFTOVERS: [&str; 5] = [
    ".luft-download",
    ".luft-stage-owner",
    "public.img",
    "startup.img",
    "state/os/default/var/lib/luft-migration",
];

fn remove(path: &Path) -> Result<()> {
    let removed = match path.symlink_metadata() {
        Ok(info) if info.is_dir() => fs::remove_dir_all(path),
        Ok(_) => fs::remove_file(path),
        Err(error) => Err(error),
    };
    match removed {
        Err(error) if error.kind() != ErrorKind::NotFound => {
            Err(error).with_context(|| format!("Cannot remove {}", path.display()))
        }
        _ => Ok(()),
    }
}

/// Keeps the settings of the version that ran last, without its passwords.
fn keep_settings(volume: &Path, version: &str) -> Result<()> {
    let name = version.rsplit(':').next().unwrap_or(version);
    let from = volume.join(DEPLOYMENTS).join(name).join("etc");
    let to = volume.join(SETTINGS);
    if from.try_exists()? && !to.try_exists()? {
        for name in PASSWORDS {
            remove(&from.join(name))?;
        }
        fs::DirBuilder::new()
            .mode(0o700)
            .recursive(true)
            .create(to.parent().unwrap())?;
        fs::rename(from, to)?;
    }
    Ok(())
}

/// Deletes the system from before, which makes room for the homes to move. Safe to repeat.
pub(super) fn clear(volume: &Path, version: Option<&str>) -> Result<()> {
    if let Some(version) = version {
        keep_settings(volume, version)?;
    }
    for name in EARLIER.iter().chain(&LEFTOVERS) {
        remove(&volume.join(name))?;
    }
    for entry in fs::read_dir(volume)? {
        let entry = entry?;
        let name = entry.file_name();
        if [".staging.", ".luft-stage-"]
            .iter()
            .any(|left| name.as_encoded_bytes().starts_with(left.as_bytes()))
        {
            remove(&entry.path())?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_homes_and_settings_when_it_is_cut_short_and_repeated() {
        let folder = tempfile::tempdir().unwrap();
        let volume = folder.path();
        let write = |name: &str| {
            let path = volume.join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, name).unwrap();
        };
        let kept = [
            "state/os/default/var/home/mira/document",
            "state/os/default/etc/NetworkManager/system-connections/home",
            "state/os/default/var/lib/bluetooth/device",
        ];
        for name in kept {
            write(name);
        }
        write("state/deploy/ab/etc/udev/own.rules");
        write("state/deploy/ab/etc/shadow");
        write("state/deploy/cd/etc/shadow");
        write("composefs/objects/one");
        write("state/os/default/var/swap/0");
        write(".staging.x/disk");
        keep_settings(volume, "v1-sha512-12:ab").unwrap();
        for _ in 0..2 {
            clear(volume, Some("v1-sha512-12:ab")).unwrap();
        }
        assert!(kept.iter().all(|name| volume.join(name).exists()));
        assert!(volume.join("earlier/etc/udev/own.rules").exists());
        assert!(!volume.join("earlier/etc/shadow").exists());
        for name in EARLIER.iter().chain(&[".staging.x"]) {
            assert!(!volume.join(name).exists(), "{name}");
        }
    }
}
