use std::collections::HashMap;
use std::path::{Path, PathBuf};

const LUFT_STORAGE: &str = "/dev/mapper/luft-machine";
const LUFT_HOMES: &str = "/dev/mapper/luft-home-";

pub struct Mounts {
    sources: HashMap<PathBuf, String>,
    root_source: String,
}

fn unescape(field: &str) -> String {
    let bytes = field.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'\\' && index + 3 < bytes.len() {
            let octal = &field[index + 1..index + 4];
            if let Ok(value) = u8::from_str_radix(octal, 8) {
                out.push(value);
                index += 4;
                continue;
            }
        }
        out.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

impl Mounts {
    pub fn read(root: &Path) -> Self {
        Self::parse(
            &std::fs::read_to_string("/proc/self/mountinfo").unwrap_or_default(),
            root,
        )
    }

    fn parse(table: &str, root: &Path) -> Self {
        let sources: HashMap<PathBuf, String> = table
            .lines()
            .filter_map(|line| {
                let (before, after) = line.split_once(" - ")?;
                let point = before.split(' ').nth(4)?;
                let source = after.split(' ').nth(1)?;
                Some((PathBuf::from(unescape(point)), unescape(source)))
            })
            .collect();
        let root_source = root
            .ancestors()
            .find_map(|ancestor| sources.get(ancestor))
            .cloned()
            .unwrap_or_default();
        Self {
            sources,
            root_source,
        }
    }

    /// Whether `directory` is on the drive being measured. Luft's own storage and the homes in it
    /// are file systems of their own on that drive.
    pub fn same_drive(&self, directory: &Path) -> bool {
        self.sources.get(directory).is_none_or(|source| {
            *source == self.root_source || source == LUFT_STORAGE || source.starts_with(LUFT_HOMES)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LUFT: &str = "\
30 1 0:27 /luft/ostree/deploy/default/var /var rw,relatime - btrfs /dev/nvme0n1p3 rw,subvol=/luft
41 30 0:51 /state/os/default/var/lib/bluetooth /var/lib/bluetooth rw,nosuid - btrfs /dev/mapper/luft-machine rw
42 30 0:58 / /var/home/mara rw,nosuid - btrfs /dev/mapper/luft-home-5f3c rw
43 30 8:17 / /var/mnt/photos\\040old rw,nosuid - ext4 /dev/sdb1 rw
";

    #[test]
    fn homes_belong_to_the_drive_luft_runs_from_and_other_drives_do_not() {
        let mounts = Mounts::parse(LUFT, Path::new("/var"));
        for inside in ["/var/cache", "/var/lib/bluetooth", "/var/home/mara"] {
            assert!(mounts.same_drive(Path::new(inside)), "{inside}");
        }
        assert!(!mounts.same_drive(Path::new("/var/mnt/photos old")));
    }
}
