use std::collections::HashSet;

use super::facts::{Facts, OtherStartup};
use super::{Kind, Part, Role, Startup, System, names};
use crate::udisks::snapshot::{Drive, Snapshot};
use crate::udisks::volumes::Volume;

const ESP: &str = "c12a7328-f81f-11d2-ba4b-00a0c93ec93b";
const XBOOTLDR: &str = "bc13c2ff-59e6-4262-a352-b275fd6f7172";
const BASIC_DATA: &str = "ebd0a0a2-b9e5-4433-87c0-68b6b72699c7";
const RESERVED: &str = "e3c9e316-0b5c-4db8-817d-f92df00215ae";
const WINDOWS_RECOVERY: &str = "de94bba4-06d1-4d40-a16a-bfd50179d6ac";
const MEET_LABELS: [&str; 3] = ["LUFT-START", "Luft", "Moving box"];
const NTFS: &str = "ntfs";
const BITLOCKER: &str = "BitLocker";
const WINDOWS_STARTUP: &str = "windows";
const GRUB_STARTUP: &str = "grub";
const FILESYSTEM: &str = "filesystem";

fn uuid(volume: &Volume) -> String {
    volume.partition_uuid.to_ascii_lowercase()
}

fn removable(volume: &Volume) -> bool {
    !volume.in_use_by_system() && !volume.typed(ESP) && !volume.typed(XBOOTLDR)
}

fn holds_windows(volume: &Volume) -> bool {
    volume.typed(BASIC_DATA) && (volume.fs_type == NTFS || volume.fs_type == BITLOCKER)
}

fn inner(volume: &Volume) -> &Volume {
    volume
        .encryption
        .as_ref()
        .and_then(|encryption| encryption.cleartext.as_deref())
        .unwrap_or(volume)
}

fn part(volume: &Volume, role: Role) -> Part {
    let contents = inner(volume);
    Part {
        block: volume.block.clone(),
        device: volume.device.clone(),
        partition_uuid: uuid(volume),
        size: volume.size,
        label: [&contents.label, &volume.label, &volume.partition_name]
            .into_iter()
            .find(|label| !label.is_empty())
            .cloned()
            .unwrap_or_default(),
        filesystem: contents.fs_type.clone(),
        role,
    }
}

fn files_of(volume: &Volume) -> Option<String> {
    let contents = inner(volume);
    (contents.usage == FILESYSTEM).then(|| contents.block.clone())
}

fn startup(found: &OtherStartup) -> Startup {
    Startup {
        esp: found.esp.clone(),
        folder: found.folder.clone(),
        entries: found
            .entries
            .iter()
            .map(|(_, label)| label.clone())
            .collect(),
    }
}

fn total(parts: &[Part]) -> u64 {
    parts.iter().map(|part| part.size).sum()
}

fn system_drive(snapshot: &Snapshot) -> String {
    snapshot
        .drives
        .iter()
        .find(|drive| drive.system)
        .or(snapshot.drives.first())
        .map(|drive| drive.id.clone())
        .unwrap_or_default()
}

fn named<'a>(snapshot: &'a Snapshot, uuids: &[String]) -> Vec<(&'a Drive, &'a Volume)> {
    snapshot
        .drives
        .iter()
        .flat_map(|drive| drive.volumes().map(move |volume| (drive, volume)))
        .filter(|(_, volume)| {
            uuids
                .iter()
                .any(|wanted| wanted.eq_ignore_ascii_case(&volume.partition_uuid))
        })
        .collect()
}

struct WindowsDrive<'a> {
    drive: &'a Drive,
    main: Vec<&'a Volume>,
    extras: Vec<Part>,
    leftover: bool,
}

fn windows_on<'a>(
    drive: &'a Drive,
    facts: &Facts,
    named: &HashSet<String>,
    store_read: bool,
) -> WindowsDrive<'a> {
    let candidates: Vec<&Volume> = drive.volumes().filter(|volume| removable(volume)).collect();
    let mut main: Vec<&Volume> = candidates
        .iter()
        .copied()
        .filter(|volume| {
            holds_windows(volume)
                && ((volume.fs_type == NTFS
                    && facts
                        .windows
                        .iter()
                        .any(|found| found.device == volume.device))
                    || named.contains(&uuid(volume)))
        })
        .collect();
    let markers: Vec<&Volume> = candidates
        .iter()
        .copied()
        .filter(|volume| volume.typed(RESERVED) || volume.typed(WINDOWS_RECOVERY))
        .collect();
    if main.is_empty() && !store_read && !markers.is_empty() {
        let locked: Vec<&Volume> = candidates
            .iter()
            .copied()
            .filter(|volume| volume.typed(BASIC_DATA) && volume.fs_type == BITLOCKER)
            .collect();
        if locked.len() == 1 {
            main = locked;
        }
    }
    let extras = if main.len() <= 1 {
        markers
            .iter()
            .map(|volume| {
                part(
                    volume,
                    if volume.typed(RESERVED) {
                        Role::Reserved
                    } else {
                        Role::Recovery
                    },
                )
            })
            .chain(
                candidates
                    .iter()
                    .filter(|volume| MEET_LABELS.contains(&inner(volume).label.as_str()))
                    .map(|volume| part(volume, Role::Meet)),
            )
            .collect()
    } else {
        Vec::new()
    };
    WindowsDrive {
        leftover: main.is_empty()
            && !markers.is_empty()
            && !candidates.iter().any(|volume| holds_windows(volume)),
        drive,
        main,
        extras,
    }
}

fn windows(snapshot: &Snapshot, facts: &Facts) -> Vec<System> {
    let loaders: Vec<&OtherStartup> = facts
        .startups
        .iter()
        .filter(|found| found.kind == WINDOWS_STARTUP)
        .collect();
    let named: HashSet<String> = loaders
        .iter()
        .flat_map(|found| found.partitions.iter().cloned())
        .collect();
    let store_read = loaders.iter().any(|found| !found.partitions.is_empty());
    let mut systems = Vec::new();
    for drive in snapshot.drives.iter().filter(|drive| !drive.removable) {
        let found = windows_on(drive, facts, &named, store_read);
        for volume in &found.main {
            let version = facts
                .windows
                .iter()
                .find(|install| install.device == volume.device)
                .and_then(|install| install.version.as_deref());
            let mut parts = vec![part(volume, Role::System)];
            if found.main.len() == 1 {
                parts.extend(found.extras.iter().cloned());
            }
            systems.push(System {
                id: format!("windows:{}", uuid(volume)),
                kind: Kind::Windows,
                name: names::windows(version),
                drive: found.drive.id.clone(),
                size: total(&parts),
                bitlocker: volume.fs_type == BITLOCKER,
                files: files_of(volume),
                startups: Vec::new(),
                parts,
            });
        }
        if found.leftover {
            systems.push(System {
                id: format!("windows:{}", found.drive.id),
                kind: Kind::Windows,
                name: names::windows(None),
                drive: found.drive.id.clone(),
                size: total(&found.extras),
                bitlocker: false,
                files: None,
                startups: Vec::new(),
                parts: found.extras,
            });
        }
    }
    let complete: Vec<usize> = systems
        .iter()
        .enumerate()
        .filter(|(_, system)| system.parts.iter().any(|part| part.role == Role::System))
        .map(|(index, _)| index)
        .collect();
    let keeper = match (complete.as_slice(), systems.len()) {
        ([only], _) => Some(*only),
        ([], 1) => Some(0),
        _ => None,
    };
    if let Some(index) = keeper {
        systems[index].startups = loaders.into_iter().map(startup).collect();
    }
    systems
}

fn linux(snapshot: &Snapshot, facts: &Facts) -> Vec<System> {
    facts
        .startups
        .iter()
        .filter(|found| found.kind == GRUB_STARTUP)
        .filter_map(|found| {
            let volumes = named(snapshot, &found.partitions);
            if volumes.iter().any(|(_, volume)| volume.in_use_by_system()) {
                return None;
            }
            let parts: Vec<Part> = volumes
                .iter()
                .filter(|(_, volume)| removable(volume))
                .map(|(_, volume)| part(volume, Role::System))
                .collect();
            let drive = volumes
                .first()
                .map(|(drive, _)| drive.id.clone())
                .or_else(|| {
                    named(snapshot, std::slice::from_ref(&found.esp))
                        .first()
                        .map(|(drive, _)| drive.id.clone())
                })
                .unwrap_or_else(|| system_drive(snapshot));
            Some(System {
                id: format!("linux:{}:{}", found.esp, found.folder.to_ascii_lowercase()),
                kind: Kind::Linux,
                name: names::linux(&found.folder, &found.entries),
                size: total(&parts),
                files: volumes.iter().find_map(|(_, volume)| files_of(volume)),
                bitlocker: false,
                startups: vec![startup(found)],
                parts,
                drive,
            })
        })
        .collect()
}

pub fn systems(snapshot: &Snapshot, facts: &Facts) -> Vec<System> {
    if !facts.luft_starts {
        return Vec::new();
    }
    let mut systems = windows(snapshot, facts);
    systems.extend(linux(snapshot, facts));
    systems
}

#[cfg(test)]
mod tests;
