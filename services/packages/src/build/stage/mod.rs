mod labels;
mod made;
pub mod tree;

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fs::{self, Metadata};
use std::io::Read;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::Result;
use walkdir::WalkDir;

use super::resolve::Refused;
use super::resolve::checks::{Place, place};
use super::resolve::rpm::{File, Rpm};
use super::root::links::Links;
use super::units;
use crate::state::manifest::Placed;
pub use labels::labels;
use luft_command::run;
pub use made::{alternatives, made};
pub use tree::{Content, Entry, Kind, Tree};

const FACTORY: &str = "/usr/share/factory";
const DIRECTORY: u32 = 0o040000;
const REGULAR: u32 = 0o100000;
const LINK: u32 = 0o120000;
const KIND: u32 = 0o170000;
const PLACED: [u32; 3] = [DIRECTORY, REGULAR, LINK];
const PRESET: &str = "usr/lib/systemd/system-preset/98-luft-system-packages.preset";
const ENABLING: [&str; 3] = [".wants", ".requires", ".upholds"];
const SOURCES: [&str; 2] = ["/etc/yum.repos.d/", "/etc/pki/rpm-gpg/"];

/// The folders of a build: `lower` is Luft's own system, `root` the same with the packages
/// installed over it, `layers` only what installing them changed, the newest first, and `files`
/// what the packages say about each of theirs.
pub struct Layout<'a> {
    pub lower: &'a Path,
    pub root: &'a Path,
    pub layers: &'a [PathBuf],
    pub files: HashMap<&'a Path, &'a File>,
}

/// The files of the packages by their paths.
pub fn files(rpms: &[Rpm]) -> HashMap<&Path, &File> {
    rpms.iter()
        .flat_map(|rpm| &rpm.files)
        .map(|file| (Path::new(&file.path), file))
        .collect()
}

impl Layout<'_> {
    /// The digest a package names for the file at `path`, when the file still has the size and
    /// time the package gave it.
    fn packaged(&self, path: &Path, metadata: &Metadata) -> Option<String> {
        let file = self.files.get(path)?;
        let as_packaged = file.size == metadata.len()
            && file.modified == metadata.mtime()
            && metadata.mtime_nsec() == 0;
        as_packaged.then(|| file.digest.clone())?
    }

    /// What installing the packages made or changed under `top`, as absolute paths that
    /// are still there and don't lead through a link that came later.
    pub fn changed(&self, top: &str) -> Result<BTreeSet<PathBuf>> {
        let mut found = BTreeSet::new();
        let mut links = Links::of(self.root)?;
        for layer in self.layers {
            let start = inside(layer, Path::new(top));
            if start.symlink_metadata().is_err() {
                continue;
            }
            for entry in WalkDir::new(&start).min_depth(1) {
                let path = Path::new("/").join(entry?.path().strip_prefix(layer)?);
                let folder = path.parent().unwrap_or(&path);
                if inside(self.root, &path).symlink_metadata().is_ok()
                    && links.folder(folder)? == folder
                {
                    found.insert(path);
                }
            }
        }
        Ok(found)
    }
}

/// Where the absolute `path` of a system is in the folder that holds it.
pub fn inside(system: &Path, path: &Path) -> PathBuf {
    system.join(path.strip_prefix("/").unwrap_or(path))
}

fn same_content(left: &Path, right: &Path) -> Result<bool> {
    let (left_meta, right_meta) = (fs::symlink_metadata(left)?, fs::symlink_metadata(right)?);
    if left_meta.file_type() != right_meta.file_type() {
        return Ok(false);
    }
    if left_meta.is_symlink() {
        return Ok(fs::read_link(left)? == fs::read_link(right)?);
    }
    if left_meta.len() != right_meta.len() || left_meta.mode() != right_meta.mode() {
        return Ok(false);
    }
    let (mut left, mut right) = (fs::File::open(left)?, fs::File::open(right)?);
    let (mut left_chunk, mut right_chunk) = (vec![0; 1 << 16], vec![0; 1 << 16]);
    loop {
        let read = left.read(&mut left_chunk)?;
        right.read_exact(&mut right_chunk[..read])?;
        if read == 0 {
            return Ok(true);
        }
        if left_chunk[..read] != right_chunk[..read] {
            return Ok(false);
        }
    }
}

enum Fate {
    Shared,
    New,
}

fn fate(layout: &Layout, rpm: &Rpm, file: &File) -> Result<Fate> {
    let path = Path::new(&file.path);
    let own = inside(layout.lower, path);
    let Ok(base) = fs::symlink_metadata(&own) else {
        return Ok(Fate::New);
    };
    let shared = match (base.is_dir(), file.is_dir()) {
        (true, true) => true,
        (false, false) => same_content(&own, &inside(layout.root, path))?,
        _ => false,
    };
    if !shared {
        return Err(Refused {
            package: rpm.name.clone(),
            reason: format!(
                "{} would replace {}, which is part of Luft.",
                rpm.name, file.path
            ),
        }
        .into());
    }
    Ok(Fate::Shared)
}

pub fn merged(tree: &mut Tree, layout: &Layout, rpms: &[Rpm]) -> Result<()> {
    for rpm in rpms {
        for file in &rpm.files {
            if file.ghost || !matches!(place(&file.path), Some(Place::Merged)) {
                continue;
            }
            if let Fate::New = fate(layout, rpm, file)? {
                let path = Path::new(&file.path);
                if file.is_dir() {
                    tree.folder(path, path)?;
                } else {
                    tree.add(path, path)?;
                }
            }
        }
    }
    Ok(())
}

/// The mode a file has in the build root. A ghost only counts when the package's scriptlets
/// made it, and a pipe or a socket never, since programs make those for themselves.
fn made_mode(layout: &Layout, file: &File) -> Option<u32> {
    let mode = if file.ghost {
        inside(layout.root, Path::new(&file.path))
            .symlink_metadata()
            .ok()?
            .mode()
    } else {
        file.mode
    };
    PLACED.contains(&(mode & KIND)).then_some(mode)
}

/// Configuration and state go into the factory folder, to be copied to /etc and /var when
/// they aren't there, like installing the package would have. Repositories and their keys are
/// left out: they're added on their own, with a confirmation.
pub fn placed(tree: &mut Tree, layout: &Layout, rpms: &[Rpm]) -> Result<Vec<Placed>> {
    let factory = Path::new(FACTORY);
    let mut entries = Vec::new();
    for rpm in rpms {
        for file in &rpm.files {
            if !matches!(place(&file.path), Some(Place::Placed))
                || SOURCES.iter().any(|prefix| file.path.starts_with(prefix))
            {
                continue;
            }
            let Some(mode) = made_mode(layout, file) else {
                continue;
            };
            if let Fate::New = fate(layout, rpm, file)? {
                entries.push(Placed {
                    path: file.path.clone(),
                    user: file.user.clone(),
                    group: file.group.clone(),
                    mode,
                });
                let path = Path::new(&file.path);
                if mode & KIND == DIRECTORY {
                    tree.folder(path, &inside(factory, path))?;
                } else {
                    tree.add(path, &inside(factory, path))?;
                }
            }
        }
    }
    entries.sort_by(|left, right| left.path.cmp(&right.path));
    Ok(entries)
}

pub struct Enabled {
    pub units: BTreeMap<String, Vec<String>>,
    pub enabled: Vec<String>,
}

pub fn enable(
    tree: &mut Tree,
    layout: &Layout,
    rpms: &[Rpm],
    requested: &BTreeSet<String>,
) -> Result<Enabled> {
    let mut units = BTreeMap::new();
    let mut installable = BTreeMap::new();
    for rpm in rpms {
        let names: Vec<String> = rpm
            .files
            .iter()
            .filter_map(|file| units::is_unit(&file.path))
            .map(str::to_owned)
            .collect();
        let startable: Vec<String> = names
            .iter()
            .filter(|name| {
                fs::read_to_string(inside(layout.root, Path::new(units::SYSTEM_UNITS)).join(name))
                    .is_ok_and(|text| units::installable(&text, name))
            })
            .cloned()
            .collect();
        if !startable.is_empty() {
            installable.insert(rpm.name.clone(), startable);
        }
        units.insert(rpm.name.clone(), names);
    }
    let all: Vec<&String> = installable.values().flatten().collect();
    if !all.is_empty() {
        let presets = units::presets(
            &installable,
            requested,
            &units::named_by_presets(layout.root),
        );
        let preset = layout.root.join(PRESET);
        fs::write(&preset, presets)?;
        run(Command::new("systemctl")
            .arg(format!("--root={}", layout.root.display()))
            .args(["preset", "--preset-mode=enable-only"])
            .args(&all))?;
        fs::remove_file(&preset)?;
    }
    Ok(Enabled {
        units,
        enabled: harvest_links(tree, layout)?,
    })
}

/// Moves the links `systemctl preset` made in /etc into the extension's /usr, so turning the
/// services on goes away with it.
fn harvest_links(tree: &mut Tree, layout: &Layout) -> Result<Vec<String>> {
    const MADE: &str = "/etc/systemd/system";
    let mut enabled = Vec::new();
    for link in layout.changed(MADE)? {
        if !inside(layout.root, &link).is_symlink() {
            continue;
        }
        let path = link.strip_prefix(MADE)?;
        tree.add(&link, &Path::new(units::SYSTEM_UNITS).join(path))?;
        let enabling = path
            .parent()
            .and_then(|parent| parent.to_str())
            .is_some_and(|parent| ENABLING.iter().any(|suffix| parent.ends_with(suffix)));
        if enabling && let Some(name) = path.file_name().and_then(|name| name.to_str()) {
            enabled.push(name.to_owned());
        }
    }
    enabled.sort();
    enabled.dedup();
    Ok(enabled)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::build::resolve::rpm::sample;

    #[test]
    fn a_file_changed_since_it_was_installed_has_no_known_digest() {
        let scratch = tempfile::tempdir().unwrap();
        let file = scratch.path().join("a");
        fs::write(&file, "packaged").unwrap();
        let at = |seconds| std::time::UNIX_EPOCH + std::time::Duration::from_secs(seconds);
        let opened = fs::File::options().write(true).open(&file).unwrap();
        opened.set_modified(at(1789603200)).unwrap();
        let mut rpm = sample("a", &["/usr/bin/a"]);
        let file_of = rpm.files.remove(0);
        rpm.files.push(File {
            size: 8,
            modified: 1789603200,
            digest: Some("d".repeat(64)),
            ..file_of
        });
        let rpms = [rpm];
        let layout = Layout {
            lower: Path::new("/nothing"),
            root: scratch.path(),
            layers: &[],
            files: files(&rpms),
        };
        let known = || layout.packaged(Path::new("/usr/bin/a"), &file.metadata().unwrap());
        assert_eq!(known(), Some("d".repeat(64)));
        fs::write(&file, "scripted").unwrap();
        assert_eq!(known(), None);
    }
}
