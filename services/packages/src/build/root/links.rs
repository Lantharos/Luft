use std::collections::HashMap;
use std::fs;
use std::os::fd::{AsRawFd, OwnedFd};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use rustix::fs::{Mode, OFlags, ResolveFlags, open, openat2};
use rustix::io::Errno;

use super::super::resolve::checks::by_hand;
use super::super::resolve::rpm::Rpm;

fn path_of(folder: &OwnedFd) -> Result<PathBuf> {
    Ok(fs::read_link(format!(
        "/proc/self/fd/{}",
        folder.as_raw_fd()
    ))?)
}

/// The links of a build root, which lead where they do on the computer: `/usr/sbin` to
/// `/usr/bin`, and never out of the root.
pub struct Links {
    root: OwnedFd,
    at: PathBuf,
    folders: HashMap<PathBuf, PathBuf>,
}

impl Links {
    pub fn of(root: &Path) -> Result<Self> {
        let root = open(
            root,
            OFlags::PATH | OFlags::DIRECTORY | OFlags::CLOEXEC,
            Mode::empty(),
        )?;
        Ok(Self {
            at: path_of(&root)?,
            root,
            folders: HashMap::new(),
        })
    }

    /// Where the absolute path of a folder leads. What isn't there yet is below what is.
    pub fn folder(&mut self, path: &Path) -> Result<PathBuf> {
        if let Some(found) = self.folders.get(path) {
            return Ok(found.clone());
        }
        let opened = openat2(
            &self.root,
            path,
            OFlags::PATH | OFlags::DIRECTORY | OFlags::CLOEXEC,
            Mode::empty(),
            ResolveFlags::IN_ROOT,
        );
        let found = match (opened, path.parent(), path.file_name()) {
            (Ok(folder), ..) => Path::new("/").join(path_of(&folder)?.strip_prefix(&self.at)?),
            (Err(Errno::NOENT | Errno::NOTDIR), Some(parent), Some(name)) => {
                self.folder(parent)?.join(name)
            }
            (Err(error), ..) => {
                return Err(error).with_context(|| format!("Following {}", path.display()));
            }
        };
        self.folders.insert(path.to_owned(), found.clone());
        Ok(found)
    }

    /// Gives the packages' files the paths they really have in the root, where installing them
    /// puts them. What's in the administrator's own folders keeps the name it's refused by.
    pub fn locate(&mut self, rpms: &mut [Rpm]) -> Result<()> {
        for file in rpms.iter_mut().flat_map(|rpm| &mut rpm.files) {
            if by_hand(&file.path) {
                continue;
            }
            let path = Path::new(&file.path);
            let located = match (path.parent(), path.file_name()) {
                (Some(parent), Some(name)) if !file.is_dir() => self.folder(parent)?.join(name),
                _ => self.folder(path)?,
            };
            if located != path {
                file.path = located
                    .into_os_string()
                    .into_string()
                    .ok()
                    .with_context(|| format!("{} has a name that isn't text", file.path))?;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::symlink;

    use super::super::super::resolve::rpm::sample;
    use super::*;

    #[test]
    fn files_get_the_paths_the_root_s_links_lead_to() {
        let root = std::env::temp_dir().join(format!("packager-links-{}", std::process::id()));
        for folder in ["usr/bin", "usr/lib/systemd/system", "etc/rc.d/init.d"] {
            fs::create_dir_all(root.join(folder)).unwrap();
        }
        symlink("bin", root.join("usr/sbin")).unwrap();
        symlink("usr/lib", root.join("lib")).unwrap();
        symlink("/etc/rc.d/init.d", root.join("etc/init.d")).unwrap();
        symlink("../../../../../..", root.join("usr/lib/out")).unwrap();
        let paths = [
            ("/usr/sbin/tool", "/usr/bin/tool"),
            ("/usr/sbin", "/usr/sbin"),
            (
                "/lib/systemd/system/a.service",
                "/usr/lib/systemd/system/a.service",
            ),
            ("/lib/new/folder/file", "/usr/lib/new/folder/file"),
            ("/etc/init.d/a", "/etc/rc.d/init.d/a"),
            ("/usr/lib/out/etc/a", "/etc/a"),
            ("/usr/local/bin/a", "/usr/local/bin/a"),
        ];
        let mut rpms = [sample("a", &paths.map(|(path, _)| path))];
        let located = Links::of(&root).and_then(|mut links| links.locate(&mut rpms));
        fs::remove_dir_all(&root).unwrap();
        located.unwrap();
        let found: Vec<&str> = rpms[0]
            .files
            .iter()
            .map(|file| file.path.as_str())
            .collect();
        assert_eq!(found, paths.map(|(_, path)| path));
    }
}
