use std::fs;
use std::io;
use std::os::unix::fs::{lchown, symlink};
use std::path::{Path, PathBuf};

/// What a reset keeps of the kiosk's home: the apps installed in it and what lists them, so
/// it starts over without fetching them again.
const KEPT: [&str; 5] = [
    ".local/share/applications",
    ".local/share/flatpak",
    ".local/share/luft/appimages",
    ".local/share/sabine",
    ".local/state/luft/preinstalled",
];

fn keeps(within: &Path) -> bool {
    KEPT.iter().any(|kept| Path::new(kept) == within)
}

fn holds_kept(within: &Path) -> bool {
    KEPT.iter()
        .any(|kept| Path::new(kept).starts_with(within) && Path::new(kept) != within)
}

fn wipe(home: &Path, within: &Path) -> io::Result<()> {
    for entry in fs::read_dir(home.join(within))? {
        let entry = entry?;
        let inside = within.join(entry.file_name());
        let kind = entry.file_type()?;
        if keeps(&inside) {
            continue;
        }
        if kind.is_dir() && holds_kept(&inside) {
            wipe(home, &inside)?;
        } else if kind.is_dir() {
            fs::remove_dir_all(entry.path())?;
        } else {
            fs::remove_file(entry.path())?;
        }
    }
    Ok(())
}

fn copy(from: &Path, to: &Path, owner: (u32, u32)) -> io::Result<()> {
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        let kind = entry.file_type()?;
        let exists = fs::symlink_metadata(&target).is_ok();
        if kind.is_dir() {
            if !exists {
                fs::create_dir(&target)?;
                fs::set_permissions(&target, entry.metadata()?.permissions())?;
                lchown(&target, Some(owner.0), Some(owner.1))?;
            }
            if fs::symlink_metadata(&target)?.is_dir() {
                copy(&entry.path(), &target, owner)?;
            }
            continue;
        }
        if exists {
            continue;
        }
        if kind.is_symlink() {
            symlink(fs::read_link(entry.path())?, &target)?;
        } else {
            fs::copy(entry.path(), &target)?;
        }
        lchown(&target, Some(owner.0), Some(owner.1))?;
    }
    Ok(())
}

/// Clears `home` back to what `skeleton` holds, keeping the apps installed in it. Never
/// follows a link the account made: only real folders are looked into.
pub fn reset(home: &Path, skeleton: &Path, owner: (u32, u32)) -> io::Result<()> {
    if !fs::symlink_metadata(home)?.is_dir() {
        return Err(io::Error::other(format!(
            "{} isn't a folder",
            home.display()
        )));
    }
    wipe(home, &PathBuf::new())?;
    copy(skeleton, home, owner)
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::MetadataExt;

    use tempfile::TempDir;

    use super::*;

    fn write(root: &Path, path: &str, text: &str) {
        let path = root.join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    #[test]
    fn starts_over_from_the_skeleton_and_keeps_installed_apps() {
        let home = TempDir::new().unwrap();
        let skeleton = TempDir::new().unwrap();
        let outside = TempDir::new().unwrap();
        let root = home.path();
        write(skeleton.path(), ".bashrc", "fresh");
        write(skeleton.path(), ".config/app/settings", "default");
        write(root, ".bashrc", "changed");
        write(root, "Documents/visitor.txt", "private");
        write(root, ".config/app/history", "private");
        write(root, ".local/share/flatpak/app/org.example.Pos/run", "app");
        write(root, ".local/share/notes", "private");
        write(outside.path(), "precious", "keep");
        symlink(outside.path(), root.join(".local/share/escape")).unwrap();
        let metadata = fs::metadata(root).unwrap();
        reset(root, skeleton.path(), (metadata.uid(), metadata.gid())).unwrap();
        let read = |path: &str| fs::read_to_string(root.join(path)).ok();
        assert_eq!(read(".bashrc").as_deref(), Some("fresh"));
        assert_eq!(read(".config/app/settings").as_deref(), Some("default"));
        assert_eq!(read(".config/app/history"), None);
        assert_eq!(read("Documents/visitor.txt"), None);
        assert_eq!(read(".local/share/notes"), None);
        assert!(
            root.join(".local/share/flatpak/app/org.example.Pos/run")
                .exists()
        );
        assert!(!root.join(".local/share/escape").exists());
        assert!(outside.path().join("precious").exists());
    }
}
