use std::collections::BTreeSet;
use std::fs;

use luft_dbus::objects::Objects;
use luft_i18n::t;
use serde::Deserialize;
use specta::Type;

use crate::udisks::snapshot;
use crate::udisks::volumes::Volume;
use crate::udisks::{self, BLOCK, Options, PARTITION, no_options};
use crate::{L10N, mounting};

const SECTOR: u64 = 512;

/// Where a partition starts on its drive. That stays the same when others go, unlike the number
/// and the block of one inside an extended partition.
#[derive(Clone, Deserialize, Type)]
pub struct Place {
    pub table: String,
    pub offset: u64,
}

impl Place {
    pub fn of(objects: &Objects, block: &str) -> Result<Self, String> {
        objects
            .get(block, PARTITION)
            .and_then(|partition| {
                Some(Self {
                    table: partition.link("Table")?,
                    offset: partition.get("Offset")?,
                })
            })
            .ok_or_else(|| t!(L10N, "luft-disks-partition-gone"))
    }

    fn find(&self, objects: &Objects) -> Option<String> {
        objects
            .implementing(PARTITION)
            .filter(|partition| !partition.flag("IsContainer"))
            .find(|partition| {
                partition.link("Table").as_ref() == Some(&self.table)
                    && partition.get("Offset") == Some(self.offset)
            })
            .map(|partition| partition.path.to_owned())
    }

    pub async fn block(&self) -> Result<String, String> {
        self.find(&udisks::objects().await?)
            .ok_or_else(|| t!(L10N, "luft-disks-partition-gone"))
    }
}

/// A partition that gets another number, which it can't while it's in use.
struct Renumbered {
    block: String,
    name: String,
    place: Place,
    uuid: String,
    mounted: bool,
}

impl Renumbered {
    fn over(volume: &Volume, table: &str) -> Self {
        Self {
            block: volume.block.clone(),
            name: [&volume.label, &volume.device]
                .into_iter()
                .find(|name| !name.is_empty())
                .cloned()
                .unwrap_or_default(),
            place: Place {
                table: table.to_owned(),
                offset: volume.offset,
            },
            uuid: volume.uuid.clone(),
            mounted: !volume.mount_points.is_empty(),
        }
    }

    fn recognised(&self, objects: &Objects) -> bool {
        self.place
            .find(objects)
            .and_then(|block| objects.get(&block, BLOCK)?.get::<String>("IdUUID"))
            .is_some_and(|uuid| uuid == self.uuid)
    }
}

/// Those after a partition inside an extended one move up a number once it's gone.
fn after(objects: &Objects, block: &str) -> Result<Vec<Renumbered>, String> {
    let snapshot = snapshot::build(objects);
    let Some((drive, gone)) = snapshot.drives.iter().find_map(|drive| {
        let gone = drive.volumes().find(|volume| volume.block == block)?;
        Some((drive, gone))
    }) else {
        return Err(t!(L10N, "luft-disks-partition-gone"));
    };
    if !gone.logical {
        return Ok(Vec::new());
    }
    drive
        .volumes()
        .filter(|volume| volume.logical && volume.number > gone.number)
        .map(|volume| {
            if volume.in_use_by_system() {
                return Err(t!(L10N, "luft-disks-before-system"));
            }
            Ok(Renumbered::over(volume, &drive.block))
        })
        .collect()
}

/// Makes sure a partition can leave its place, which gives those after it other numbers.
pub async fn can_leave(block: &str) -> Result<(), String> {
    after(&udisks::objects().await?, block).map(drop)
}

async fn mount_again(partitions: &[Renumbered]) -> Result<(), String> {
    let objects = udisks::objects().await?;
    let mounted: Vec<String> = partitions
        .iter()
        .filter(|partition| partition.mounted)
        .filter_map(|partition| partition.place.find(&objects))
        .collect();
    mounting::mount_again(&mounted).await;
    Ok(())
}

/// Where the system has the partitions of a drive.
fn known(table: &str) -> BTreeSet<u64> {
    let name = table.rsplit('/').next().unwrap_or_default();
    let number = |path: std::path::PathBuf| -> Option<u64> {
        fs::read_to_string(path).ok()?.trim().parse().ok()
    };
    fs::read_dir(format!("/sys/class/block/{name}"))
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path().join("partition").exists())
        .filter_map(|entry| Some(number(entry.path().join("start"))? * SECTOR))
        .collect()
}

fn listed(objects: &Objects, table: &str) -> BTreeSet<u64> {
    objects
        .implementing(PARTITION)
        .filter(|partition| partition.link("Table").as_deref() == Some(table))
        .filter_map(|partition| partition.get("Offset"))
        .collect()
}

/// Waits until a partition is gone everywhere and those after it have their new numbers.
async fn caught_up(gone: &Place, partitions: &[Renumbered]) -> Result<bool, String> {
    let caught_up = udisks::noticed(|objects| {
        let known = known(&gone.table);
        let all = !known.contains(&gone.offset)
            && listed(objects, &gone.table) == known
            && partitions
                .iter()
                .all(|partition| partition.recognised(objects));
        all.then_some(())
    });
    Ok(caught_up.await?.is_some())
}

/// Unmounts a partition after those that get another number with it.
async fn free(objects: &Objects, block: &str, partitions: &[Renumbered]) -> Result<(), String> {
    for Renumbered { block, name, .. } in partitions {
        mounting::release_in(objects, block)
            .await
            .map_err(|error| {
                if error == udisks::CANCELLED {
                    return error;
                }
                t!(L10N, "luft-disks-later-in-use", name = name.as_str())
            })?;
    }
    mounting::release_in(objects, block).await
}

/// Takes a partition out of its table, after unmounting what it takes to do that.
pub async fn take_out(block: &str, options: Options<'_>) -> Result<(), String> {
    let objects = udisks::objects().await?;
    let partitions = after(&objects, block)?;
    let place = Place::of(&objects, block)?;
    if let Err(error) = free(&objects, block, &partitions).await {
        mount_again(&partitions).await?;
        return Err(error);
    }
    if let Err(error) = udisks::run(block, PARTITION, "Delete", &(options,)).await {
        mount_again(&partitions).await?;
        return Err(error);
    }
    if partitions.is_empty() {
        return Ok(());
    }
    if !caught_up(&place, &partitions).await? {
        udisks::run(&place.table, BLOCK, "Rescan", &(no_options(),)).await?;
        if !caught_up(&place, &partitions).await? {
            return Err(t!(L10N, "luft-disks-not-renumbered"));
        }
    }
    mount_again(&partitions).await
}

pub async fn delete(block: &str) -> Result<(), String> {
    let options = mounting::tear_down(&udisks::objects().await?, block);
    take_out(block, options).await
}
