use luft_partitions::STATE_TYPE;
use serde::Serialize;
use specta::Type;

use super::volumes::{Segment, Volume};

const ROOTS: [&str; 2] = ["/sysroot", "/"];

#[derive(Serialize, Clone, Debug, PartialEq, Eq, Type)]
#[serde(
    rename = "LuftReach",
    tag = "kind",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub enum Reach {
    After,
    Apart { between: Vec<String> },
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq, Type)]
#[serde(rename = "LuftRoom")]
pub struct Room {
    pub offset: u64,
    pub size: u64,
    pub reach: Reach,
}

fn is_root(volume: &Volume) -> bool {
    volume
        .mount_points
        .iter()
        .any(|point| ROOTS.contains(&point.as_str()))
}

fn typed(segment: &Segment, kind: &str) -> bool {
    matches!(segment, Segment::Volume(volume) if volume
        .partition_type
        .as_deref()
        .is_some_and(|own| own.eq_ignore_ascii_case(kind)))
}

/// Luft keeps everyone's files in the partition right after its own.
fn storage(segments: &[Segment]) -> Option<usize> {
    let root = segments
        .iter()
        .position(|segment| matches!(segment, Segment::Volume(volume) if is_root(volume)))?;
    segments
        .get(root + 1)
        .is_some_and(|next| typed(next, STATE_TYPE))
        .then_some(root + 1)
}

pub fn claim_storage(segments: &mut [Segment]) {
    if let Some(index) = storage(segments)
        && let Segment::Volume(storage) = &mut segments[index]
    {
        storage.system = true;
    }
}

fn blocks(segments: &[Segment]) -> Vec<String> {
    segments
        .iter()
        .filter_map(|segment| match segment {
            Segment::Volume(volume) => Some(volume.block.clone()),
            Segment::Free { .. } => None,
        })
        .collect()
}

pub fn rooms(segments: &[Segment]) -> Vec<Room> {
    let Some(storage) = storage(segments) else {
        return Vec::new();
    };
    segments
        .iter()
        .enumerate()
        .skip(storage + 1)
        .filter_map(|(index, segment)| {
            let Segment::Free { offset, size } = segment else {
                return None;
            };
            let between = blocks(&segments[storage + 1..index]);
            Some(Room {
                offset: *offset,
                size: *size,
                reach: if between.is_empty() {
                    Reach::After
                } else {
                    Reach::Apart { between }
                },
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const GIB: u64 = 1 << 30;

    fn volume(block: &str, kind: &str, mount: &str) -> Segment {
        Segment::Volume(Box::new(Volume {
            block: block.to_owned(),
            device: String::new(),
            number: None,
            offset: 0,
            size: GIB,
            label: String::new(),
            usage: String::new(),
            fs_type: String::new(),
            uuid: String::new(),
            mount_points: [mount]
                .into_iter()
                .filter(|point| !point.is_empty())
                .map(str::to_owned)
                .collect(),
            used: None,
            swap_active: false,
            system: false,
            partition_type: Some(kind.to_owned()),
            partition_name: String::new(),
            partition_uuid: String::new(),
            flags: Vec::new(),
            logical: false,
            encryption: None,
            startup: None,
            job: None,
        }))
    }

    fn free(offset: u64) -> Segment {
        Segment::Free { offset, size: GIB }
    }

    fn reaches(segments: &[Segment]) -> Vec<Reach> {
        rooms(segments).into_iter().map(|room| room.reach).collect()
    }

    #[test]
    fn the_storage_right_after_luft_is_its_own() {
        let mut segments = [
            volume("other-luft", "", ""),
            volume("other-storage", STATE_TYPE, ""),
            volume("luft", "", "/sysroot"),
            volume("storage", STATE_TYPE, "/var/lib/bluetooth"),
            volume("data", "", "/var/mnt/data"),
        ];
        claim_storage(&mut segments);
        let system: Vec<bool> = segments.iter().map(Segment::system).collect();
        assert_eq!(system, [false, false, false, true, false]);
    }

    #[test]
    fn luft_only_grows_into_the_space_after_its_storage() {
        assert_eq!(
            reaches(&[
                free(0),
                volume("luft", "", "/sysroot"),
                volume("storage", STATE_TYPE, ""),
                free(1),
                volume("data", "", ""),
                free(2),
            ]),
            [
                Reach::After,
                Reach::Apart {
                    between: vec!["data".to_owned()]
                }
            ]
        );
    }
}
