use std::path::Path;

use luft_disks::udisks::snapshot::Drive;
use luft_disks::udisks::volumes::Volume;

use crate::system::mount::Mounted;

const READ_ONLY: [(&str, &str); 3] = [
    ("btrfs", "ro,subvolid=5"),
    ("ext4", "ro,noload"),
    ("xfs", "ro,norecovery"),
];

fn named_by(release: &str) -> String {
    let field = |wanted: &str| {
        release
            .lines()
            .filter_map(|line| line.split_once('='))
            .find(|(key, _)| *key == wanted)
            .map(|(_, value)| value.trim().trim_matches(['"', '\'']).to_owned())
    };
    field("PRETTY_NAME")
        .or_else(|| field("NAME"))
        .unwrap_or_else(|| "Linux".to_owned())
}

fn installed_in(root: &Path) -> Option<String> {
    if !root.join("etc/fstab").is_file() {
        return None;
    }
    let release = std::fs::read_to_string(root.join("etc/os-release")).ok()?;
    Some(named_by(&release))
}

fn installed_on(volume: &Volume, scratch: &Path) -> Vec<String> {
    let Some((_, options)) = READ_ONLY.iter().find(|(kind, _)| *kind == volume.fs_type) else {
        return Vec::new();
    };
    let mounted = match Mounted::new(&volume.device, options, scratch) {
        Ok(mounted) => mounted,
        Err(error) => {
            eprintln!("{} couldn't be looked into: {error:#}", volume.device);
            return Vec::new();
        }
    };
    let mut names = Vec::from_iter(installed_in(mounted.path()));
    if volume.fs_type == "btrfs"
        && let Ok(subvolumes) = std::fs::read_dir(mounted.path())
    {
        names.extend(
            subvolumes
                .flatten()
                .filter_map(|subvolume| installed_in(&subvolume.path())),
        );
    }
    names
}

/// The names of the Linux systems installed on `drive`.
pub fn find(drive: &Drive, scratch: &Path) -> Vec<String> {
    let mut names: Vec<String> = drive
        .volumes()
        .flat_map(|volume| installed_on(volume, scratch))
        .collect();
    names.sort();
    names.dedup();
    names
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_systems_as_they_name_themselves() {
        let fedora = "NAME=\"Fedora Linux\"\nID=fedora\nPRETTY_NAME=\"Fedora Linux 45 (Workstation Edition)\"\n";
        assert_eq!(named_by(fedora), "Fedora Linux 45 (Workstation Edition)");
        assert_eq!(named_by("NAME='Arch Linux'\nID=arch\n"), "Arch Linux");
        assert_eq!(named_by("ID=homemade\n"), "Linux");
    }
}
