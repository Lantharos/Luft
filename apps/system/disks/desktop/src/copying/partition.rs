use std::os::fd::OwnedFd;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use luft_disks::partitions::{self, Place};
use luft_disks::resize;
use luft_i18n::t;
use serde::Deserialize;

use super::transfer::{Progress, length, transfer};
use super::{open_for_backup, used};
use crate::actions::guard::Guard;
use crate::actions::mounting;
use crate::actions::plan::moving::MoveProgress;
use crate::events::{Event, Events};
use crate::l10n::L10N;
use crate::udisks::{self, BLOCK, FILESYSTEM, TABLE, no_options};

const ALIGNMENT: u64 = 1024 * 1024;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Copy {
    source: Place,
    table: String,
    offset: u64,
    size: u64,
    partition_type: String,
    name: String,
    label: String,
}

/// Lets a copy that's underway be stopped.
#[derive(Clone, Default)]
pub struct Stop(Arc<AtomicBool>);

impl Stop {
    pub fn now(&self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

/// A new identifier, written the way `filesystem` keeps them.
fn identifier(filesystem: &str) -> Result<Option<String>, String> {
    let random = std::fs::read_to_string("/proc/sys/kernel/random/uuid")
        .map_err(|error| error.to_string())?;
    let digits = random.trim().replace('-', "").to_uppercase();
    Ok(match filesystem {
        "f2fs" => None,
        "ntfs" => Some(digits[..16].to_owned()),
        "vfat" | "exfat" => Some(format!("{}-{}", &digits[..4], &digits[4..8])),
        _ => Some(random.trim().to_owned()),
    })
}

/// Fills the new partition, and returns what it holds.
async fn fill(
    events: &Events,
    stop: &Stop,
    source: &str,
    target: &str,
) -> Result<(String, Vec<String>), String> {
    let objects = udisks::objects().await?;
    let filesystem = objects
        .get(source, BLOCK)
        .and_then(|source| source.get::<String>("IdType"))
        .unwrap_or_default();
    let size = objects
        .get(source, BLOCK)
        .and_then(|source| source.get::<u64>("Size"))
        .ok_or_else(|| t!(L10N, "disks-partition-gone"))?;
    let into: zbus::OwnedFd =
        udisks::call(target, BLOCK, "OpenForRestore", &(no_options(),)).await?;
    let into = std::fs::File::from(OwnedFd::from(into));
    let (mounted, from) = open_for_backup(&objects, source).await?;
    let (events, stop, kind) = (events.clone(), stop.clone(), filesystem.clone());
    let copied = tokio::task::spawn_blocking(move || {
        let spans = used::spans(&from, &kind, size);
        let total = length(&spans);
        let report = |Progress { copied, .. }| {
            events.emit(Event::Move(MoveProgress { copied, total }));
        };
        transfer(&from, &into, &spans, &stop.0, report)
    })
    .await
    .map_err(|error| error.to_string())
    .flatten();
    if let Err(error) = copied {
        mounting::mount_again(&mounted).await;
        return Err(error);
    }
    Ok((filesystem, mounted))
}

/// Makes the copy a filesystem of its own, as big as its partition is meant to be. Those that are
/// mounted to grow only can be once they aren't taken for the original.
async fn settle(block: &str, filesystem: &str, copy: &Copy, grows: bool) -> Result<(), String> {
    udisks::run(block, BLOCK, "Rescan", &(no_options(),)).await?;
    let checked = resize::checked_first(filesystem);
    if checked && grows {
        resize::resize(block, copy.size, true).await?;
    } else if checked {
        resize::repair(block).await?;
    }
    if let Some(identifier) = identifier(filesystem)? {
        udisks::run(
            block,
            FILESYSTEM,
            "SetUUID",
            &(identifier.as_str(), no_options()),
        )
        .await?;
    }
    let label = udisks::objects()
        .await?
        .get(block, BLOCK)
        .and_then(|target| target.get::<String>("IdLabel"))
        .unwrap_or_default();
    if label != copy.label {
        mounting::set_label(block, &copy.label).await?;
    }
    if grows && !checked {
        resize::resize(block, copy.size, true).await?;
    }
    Ok(())
}

/// Copies a partition into free space, and returns the new one. There's either
/// a whole copy in the end or none.
pub async fn copy(events: &Events, stop: &Stop, copy: Copy) -> Result<String, String> {
    let source = copy.source.block().await?;
    let size = Guard::source(&source).await?;
    let smallest = size.div_ceil(ALIGNMENT) * ALIGNMENT;
    Guard::table(&copy.table)
        .await?
        .free(copy.offset, copy.size.max(smallest))?;
    stop.0.store(false, Ordering::Relaxed);
    let target = udisks::created(
        &copy.table,
        TABLE,
        "CreatePartition",
        &(
            copy.offset,
            smallest,
            copy.partition_type.as_str(),
            copy.name.as_str(),
            no_options(),
        ),
    )
    .await?;
    let made = match fill(events, stop, &source, &target).await {
        Ok((filesystem, mounted)) => {
            let settled = settle(&target, &filesystem, &copy, copy.size > smallest).await;
            mounting::mount_again(&mounted).await;
            settled
        }
        Err(error) => Err(error),
    };
    if let Err(error) = made {
        partitions::delete(&target).await?;
        return Err(error);
    }
    Ok(target)
}
