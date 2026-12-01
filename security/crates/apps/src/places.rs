use std::collections::BTreeSet;
use std::fs;
use std::path::{Component, Path, PathBuf};

use crate::desktop;

const MOUNTS: &str = "/proc/self/mountinfo";
const SABINE: &str = "/usr/lib/sabine";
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

/// A mount: the folder it shows of its filesystem, and where.
struct Mount {
    root: PathBuf,
    point: PathBuf,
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
            let mut fields = line.split(' ').skip(3);
            Some(Mount {
                root: unescape(fields.next()?),
                point: unescape(fields.next()?),
            })
        })
        .collect()
}

/// Where `path` is within its own filesystem, which is what the kernel walks up to the top.
fn within_filesystem(path: &Path, mounts: &[Mount]) -> Option<PathBuf> {
    let mount = mounts
        .iter()
        .filter(|mount| path.starts_with(&mount.point))
        .max_by_key(|mount| mount.point.components().count())?;
    Some(mount.root.join(path.strip_prefix(&mount.point).ok()?))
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
/// such as Luft's apps in `/usr/lib/sabine`, or else the program its launcher runs.
fn places(app: &str) -> Vec<PathBuf> {
    let sabine = Path::new(SABINE).join(app);
    if sabine.is_dir() {
        return vec![sabine];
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
    let sabine = fs::read_dir(SABINE)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path().is_dir())
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|name| name.contains('.'));
    sabine.chain(desktop::shown()).collect()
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
    fn long_names_are_cut_where_the_kernel_side_stops_reading() {
        let long = "a".repeat(80);
        let names = names_of(&Path::new("/usr/lib").join(&long));
        assert_eq!(names[..2], [b"usr".to_vec(), b"lib".to_vec()]);
        assert_eq!(names[2].len(), NAME);
    }
}
