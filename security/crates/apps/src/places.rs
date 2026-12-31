use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Component, Path, PathBuf};

use crate::desktop;

const MOUNTS: &str = "/proc/self/mountinfo";
const APPS: [&str; 2] = ["/usr/lib/luft/apps", "/usr/lib/sabine"];
const USR: &str = "/usr";
const SHARED: [&str; 7] = [
    "/usr/bin",
    "/usr/sbin",
    "/usr/libexec",
    "/usr/lib",
    "/usr/lib64",
    "/usr/local/bin",
    "/opt",
];
const NAME: usize = 59;
/// Where the system's own programs are: the image, its packages and Flatpaks installed for
/// everyone.
const SYSTEM: [&str; 3] = ["/", "/usr", "/var/lib/flatpak"];
const READ_ONLY: u32 = 1;
const WRITABLE: u32 = 0;

/// A mount: the folder it shows of its filesystem, and where, and the filesystem's device as
/// the kernel numbers it and whether nothing can change it.
struct Mount {
    root: PathBuf,
    point: PathBuf,
    device: u32,
    read_only: bool,
}

fn device(field: &str) -> Option<u32> {
    let (major, minor) = field.split_once(':')?;
    Some((major.parse::<u32>().ok()? << 20) | minor.parse::<u32>().ok()?)
}

fn unescape(field: &str) -> PathBuf {
    let mut text = String::new();
    let mut rest = field;
    while let Some(at) = rest.find('\\') {
        text.push_str(&rest[..at]);
        let code = rest
            .get(at + 1..at + 4)
            .and_then(|octal| u8::from_str_radix(octal, 8).ok());
        match code {
            Some(byte) => {
                text.push(char::from(byte));
                rest = &rest[at + 4..];
            }
            None => {
                text.push('\\');
                rest = &rest[at + 1..];
            }
        }
    }
    text.push_str(rest);
    PathBuf::from(text)
}

fn mounts(text: &str) -> Vec<Mount> {
    text.lines()
        .filter_map(|line| {
            let (mount, filesystem) = line.split_once(" - ")?;
            let mut fields = mount.split(' ').skip(2);
            let options = filesystem.split(' ').nth(2)?;
            Some(Mount {
                device: device(fields.next()?)?,
                root: unescape(fields.next()?),
                point: unescape(fields.next()?),
                read_only: options.split(',').any(|option| option == "ro"),
            })
        })
        .collect()
}

fn mount_of<'a>(path: &Path, mounts: &'a [Mount]) -> Option<&'a Mount> {
    mounts
        .iter()
        .filter(|mount| path.starts_with(&mount.point))
        .max_by_key(|mount| mount.point.components().count())
}

/// Where `path` is within its own filesystem, which is what the kernel walks up to the top.
fn within_filesystem(path: &Path, mounts: &[Mount]) -> Option<PathBuf> {
    let mount = mount_of(path, mounts)?;
    Some(mount.root.join(path.strip_prefix(&mount.point).ok()?))
}

fn system_filesystems_in(mounts: &[Mount]) -> BTreeMap<u32, u32> {
    let mut filesystems = BTreeMap::new();
    for mount in SYSTEM
        .iter()
        .filter_map(|place| mount_of(Path::new(place), mounts))
    {
        let kind = if mount.read_only { READ_ONLY } else { WRITABLE };
        filesystems
            .entry(mount.device)
            .and_modify(|known: &mut u32| *known = (*known).min(kind))
            .or_insert(kind);
    }
    filesystems
}

/// The filesystems the system's own programs are on, by the kernel's number for each, and
/// whether it's read-only.
pub fn system_filesystems() -> BTreeMap<u32, u32> {
    system_filesystems_in(&mounts(&fs::read_to_string(MOUNTS).unwrap_or_default()))
}

/// The path's names from the top, each cut to the length the kernel side reads.
fn names_of(path: &Path) -> Vec<Vec<u8>> {
    path.components()
        .filter_map(|component| match component {
            Component::Normal(name) => {
                let name = name.as_encoded_bytes();
                Some(name[..name.len().min(NAME)].to_vec())
            }
            _ => None,
        })
        .collect()
}

/// The files and folders that make up `app` on this system: its own folder when it has one,
/// such as Luft's apps in `/usr/lib/luft/apps`, or else the program its launcher runs.
fn places(app: &str) -> Vec<PathBuf> {
    let own = APPS.map(|apps| Path::new(apps).join(app));
    if let Some(folder) = own.into_iter().find(|folder| folder.is_dir()) {
        return vec![folder];
    }
    let Some(program) = desktop::program(app).and_then(|program| fs::canonicalize(program).ok())
    else {
        return Vec::new();
    };
    match program.parent() {
        Some(folder) if !SHARED.iter().any(|shared| folder == Path::new(shared)) => {
            vec![folder.to_owned()]
        }
        _ => vec![program],
    }
}

/// The names a place under `/usr` has whether or not system packages are merged over it,
/// which mounts `/usr` on its own, and the name it has in its filesystem now.
fn names(place: &Path, mounts: &[Mount]) -> Vec<PathBuf> {
    let mut names = vec![place.to_owned()];
    names.extend(
        place
            .strip_prefix(USR)
            .ok()
            .map(|rest| Path::new("/").join(rest)),
    );
    names.extend(within_filesystem(place, mounts));
    names
}

/// Every place `apps` run from on this system, as the names of its path.
pub fn of<'a>(apps: impl IntoIterator<Item = &'a str>) -> BTreeSet<Vec<Vec<u8>>> {
    let mounts = mounts(&fs::read_to_string(MOUNTS).unwrap_or_default());
    apps.into_iter()
        .flat_map(places)
        .flat_map(|place| names(&place, &mounts))
        .map(|place| names_of(&place))
        .collect()
}

/// The apps that come with the system: Luft's own and every other one Start shows.
pub fn system_apps() -> BTreeSet<String> {
    let own = APPS
        .iter()
        .flat_map(|apps| fs::read_dir(apps).into_iter().flatten().flatten())
        .filter(|entry| entry.path().is_dir())
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|name| name.contains('.'));
    own.chain(desktop::shown()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const MOUNTINFO: &str = "\
25 1 0:26 / / ro,relatime shared:1 - overlay composefs ro
40 25 259:3 /ostree/deploy/default/var /var rw,relatime shared:4 - btrfs /dev/vda3 rw
51 25 0:45 / /usr ro,nodev,relatime shared:9 - overlay sysext ro
60 40 259:3 /home/with\\040space /var/home/ana rw shared:5 - btrfs /dev/vda3 rw
";

    #[test]
    fn places_are_named_from_the_top_of_their_own_filesystem() {
        let mounts = mounts(MOUNTINFO);
        let within = |path: &str| within_filesystem(Path::new(path), &mounts).unwrap();
        assert_eq!(within("/usr/bin/game"), Path::new("/bin/game"));
        assert_eq!(within("/etc/hosts"), Path::new("/etc/hosts"));
        assert_eq!(
            within("/var/lib/flatpak/app"),
            Path::new("/ostree/deploy/default/var/lib/flatpak/app")
        );
        assert_eq!(
            within("/var/home/ana/bin"),
            Path::new("/home/with space/bin")
        );
    }

    #[test]
    fn the_system_is_on_the_image_its_packages_and_the_writable_drive() {
        let filesystems = system_filesystems_in(&mounts(MOUNTINFO));
        assert_eq!(
            filesystems,
            BTreeMap::from([
                (26, READ_ONLY),
                (45, READ_ONLY),
                ((259 << 20) | 3, WRITABLE)
            ])
        );
    }

    #[test]
    fn long_names_are_cut_where_the_kernel_side_stops_reading() {
        let long = "a".repeat(80);
        let names = names_of(&Path::new("/usr/lib").join(&long));
        assert_eq!(names[..2], [b"usr".to_vec(), b"lib".to_vec()]);
        assert_eq!(names[2].len(), NAME);
    }
}
