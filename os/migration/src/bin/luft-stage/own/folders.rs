use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use luft_storage::KEPT_FOLDERS;

use super::{entries, from_packages};

/// Where services keep folders named after themselves.
const PARENTS: [&str; 3] = ["", "lib", "lib/private"];
/// Folders of Luft that neither its files nor its units name, now or in an earlier version.
const LUFTS: [&str; 13] = [
    "home",
    "lib/NetworkManager",
    "lib/containers",
    "lib/extensions",
    "lib/installer",
    "lib/passim",
    "lib/plymouth",
    "lib/private",
    "lib/tpm2-tss",
    "lib/trustd",
    "lib/unbound",
    "roothome",
    "swap",
];
const LUFTS_NAMES: [&str; 3] = ["kestrel", "luft", "remoted"];

/// The folders in `/var` that `system` makes for itself and its services.
fn named(system: &Path) -> Result<BTreeSet<PathBuf>> {
    let mut paths = BTreeSet::new();
    for file in entries(&system.join("usr/lib/tmpfiles.d"))? {
        let text = String::from_utf8_lossy(&fs::read(file)?).into_owned();
        let named = text
            .lines()
            .filter_map(|line| line.split_whitespace().nth(1));
        paths.extend(
            named
                .filter_map(|path| path.strip_prefix("/var/"))
                .map(PathBuf::from),
        );
    }
    for file in entries(&system.join("usr/lib/systemd/system"))? {
        if file.extension().is_none_or(|kind| kind != "service") || !file.is_file() {
            continue;
        }
        let text = String::from_utf8_lossy(&fs::read(file)?).into_owned();
        let folders = text
            .lines()
            .filter_map(|line| line.trim().strip_prefix("StateDirectory="))
            .flat_map(str::split_whitespace)
            .filter_map(|name| name.split(':').next());
        for name in folders {
            paths.extend([
                Path::new("lib").join(name),
                Path::new("lib/private").join(name),
            ]);
        }
    }
    Ok(paths)
}

/// The folders in `var` that someone, or a program they installed by hand, made there.
fn found(var: &Path, image: &Path, system: &Path) -> Result<Vec<PathBuf>> {
    let mut known = named(system)?;
    known.extend(LUFTS.map(PathBuf::from));
    known.extend(
        from_packages(var)?
            .iter()
            .filter_map(|path| Some(path.strip_prefix("/var").ok()?.to_owned())),
    );
    let mut found = Vec::new();
    for parent in PARENTS {
        for folder in entries(&var.join(parent))? {
            let inside = folder.strip_prefix(var)?;
            let name = folder.file_name().and_then(|name| name.to_str());
            let theirs = name.is_some_and(|name| {
                !LUFTS_NAMES.iter().any(|own| name.starts_with(own)) && !name.contains('\n')
            }) && !known.iter().any(|path| path.starts_with(inside))
                && !image.join("var").join(inside).exists();
            if theirs && folder.symlink_metadata()?.is_dir() && !entries(&folder)?.is_empty() {
                found.push(Path::new("/var").join(inside));
            }
        }
    }
    Ok(found)
}

/// Adds the folders to the list of those the new system takes from the encrypted volume.
pub(super) fn carry(image: &Path, var: &Path) -> Result<()> {
    let found = found(var, image, Path::new("/"))?;
    if found.is_empty() {
        return Ok(());
    }
    let list = var.join(Path::new(KEPT_FOLDERS).strip_prefix("/var")?);
    let mut lines = if list.try_exists()? {
        fs::read_to_string(&list)?
    } else {
        String::new()
    };
    for folder in found.iter().filter_map(|folder| folder.to_str()) {
        if !lines.lines().any(|line| line == folder) {
            println!("Bringing {folder} along");
            lines.push_str(folder);
            lines.push('\n');
        }
    }
    fs::create_dir_all(list.parent().context("The list is in a folder")?)?;
    Ok(fs::write(list, lines)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_folders_the_system_has_no_name_for() {
        let [var, image, system] = [(); 3].map(|()| tempfile::tempdir().unwrap());
        let write = |root: &Path, path: &str, text: &str| {
            fs::create_dir_all(root.join(path).parent().unwrap()).unwrap();
            fs::write(root.join(path), text).unwrap();
        };
        for state in [
            "home/mira/file",
            "www/index.html",
            "lib/my-server/db",
            "lib/colord/mapping.db",
            "lib/upower/history",
            "lib/chrony/drift",
            "lib/mosquitto/db",
            "lib/private/notes/db",
            "lib/kestrel-greeter/state",
            "lib/lone-file",
        ] {
            write(var.path(), state, "state");
        }
        fs::create_dir_all(var.path().join("lib/empty")).unwrap();
        write(
            var.path(),
            super::super::FOOTPRINT,
            r#"{"paths":["/var/lib/mosquitto"],"users":[]}"#,
        );
        fs::create_dir_all(image.path().join("var/lib/colord")).unwrap();
        write(
            system.path(),
            "usr/lib/tmpfiles.d/chrony.conf",
            "d /var/lib/chrony/dumps 0750 - - -\n",
        );
        write(
            system.path(),
            "usr/lib/systemd/system/upower.service",
            "[Service]\nStateDirectory=upower:power\n",
        );
        assert_eq!(
            found(var.path(), image.path(), system.path()).unwrap(),
            ["/var/www", "/var/lib/my-server", "/var/lib/private/notes"].map(PathBuf::from)
        );
    }
}
