use std::fs;
use std::io;
use std::os::fd::AsRawFd;
use std::path::{Path, PathBuf};

use anyhow::Result;
use luft_storage::{PROTECTED, protected};
use rustix::fs::CWD;
use rustix::mount::{OpenTreeFlags, open_tree};

const SETTINGS: &str = "/etc";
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
        for entry in fs::read_dir(&path)? {
            search(entry?.path(), settings, image, found)?;
        }
    } else if info.is_file() && changed(&path, &image.join(inside))? {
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

/// The files in `/etc` that aren't as the running system came with them, where the new one only
/// goes by its own.
pub(super) fn list() -> Result<Vec<String>> {
    let system = open_tree(
        CWD,
        "/",
        OpenTreeFlags::OPEN_TREE_CLONE | OpenTreeFlags::OPEN_TREE_CLOEXEC,
    )?;
    let image = PathBuf::from(format!("/proc/self/fd/{}/etc", system.as_raw_fd()));
    let files = differing(Path::new(SETTINGS), &image)?;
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
}
