pub mod moving;
pub mod underway;

use crate::copying::partition::{self, Copy, Stop};
use crate::events::Events;
use crate::l10n::L10N;
use luft_disks::partitions::{self, Place};
use luft_disks::resize;
use luft_i18n::t;
use serde::Deserialize;

use super::encryption;
use super::formatting::{self, Format};
use super::guard::Guard;
use super::mounting;
use crate::udisks::{self, ENCRYPTED, FILESYSTEM, PARTITION, TABLE, no_options};

#[derive(Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum PlanStep {
    Create {
        table: String,
        offset: u64,
        size: u64,
        partition_type: String,
        name: String,
        flags: Vec<u8>,
        filesystem: String,
        label: String,
    },
    Copy(Copy),
    Delete {
        at: Place,
    },
    Place {
        at: Place,
        offset: u64,
        size: u64,
        passphrase: Option<String>,
    },
    Format {
        at: Place,
        filesystem: String,
        label: String,
    },
    Change {
        at: Place,
        partition_type: Option<String>,
        name: Option<String>,
        flags: Option<Vec<u8>>,
        label: Option<String>,
    },
}

pub async fn run(events: &Events, stop: &Stop, step: PlanStep) -> Result<Option<u64>, String> {
    match step {
        PlanStep::Create {
            table,
            offset,
            size,
            partition_type,
            name,
            flags,
            filesystem,
            label,
        } => {
            Guard::table(&table).await?.free(offset, size)?;
            let created = if filesystem.is_empty() {
                udisks::created(
                    &table,
                    TABLE,
                    "CreatePartition",
                    &(
                        offset,
                        size,
                        partition_type.as_str(),
                        name.as_str(),
                        no_options(),
                    ),
                )
                .await?
            } else {
                formatting::create(
                    &table,
                    (offset, size),
                    (&partition_type, &name),
                    &Format::plain(&filesystem, label)?,
                )
                .await?
            };
            if !flags.is_empty() {
                set_flags(&created, &flags).await?;
            }
            offset_of(&created).await.map(Some)
        }
        PlanStep::Copy(copy) => {
            let copied = partition::copy(events, stop, copy).await?;
            offset_of(&copied).await.map(Some)
        }
        PlanStep::Delete { at } => {
            let block = at.block().await?;
            Guard::volume(&block).await?.changeable()?;
            partitions::delete(&block).await.map(|()| None)
        }
        PlanStep::Place {
            at,
            offset,
            size,
            passphrase,
        } => place(events, &at.block().await?, offset, size, passphrase).await,
        PlanStep::Format {
            at,
            filesystem,
            label,
        } => {
            let block = at.block().await?;
            Guard::volume(&block).await?.changeable()?;
            formatting::format_volume(&block, &Format::plain(&filesystem, label)?)
                .await
                .map(|()| None)
        }
        PlanStep::Change {
            at,
            partition_type,
            name,
            flags,
            label,
        } => {
            let block = at.block().await?;
            Guard::volume(&block).await?.changeable()?;
            change(&block, partition_type, name, flags, label)
                .await
                .map(|()| None)
        }
    }
}

/// Where a partition came to be, which can be a little after where it was asked to.
async fn offset_of(block: &str) -> Result<u64, String> {
    Place::of(&udisks::objects().await?, block).map(|place| place.offset)
}

async fn place(
    events: &Events,
    block: &str,
    offset: u64,
    size: u64,
    passphrase: Option<String>,
) -> Result<Option<u64>, String> {
    let guard = Guard::volume(block).await?;
    guard.changeable()?;
    guard.fits(offset, size)?;
    if offset != guard.offset {
        partitions::can_leave(block).await?;
    }
    let passphrase = if guard.encrypted {
        Some(encryption::passphrase_for(block, passphrase).await)
    } else {
        None
    };
    if size < guard.size || offset == guard.offset {
        resize(block, size, passphrase.as_deref()).await?;
    }
    if offset == guard.offset {
        return Ok(None);
    }
    mounting::release(block).await?;
    let moved = moving::shift(events, block, offset, guard.label()).await?;
    let contents = match &passphrase {
        Some(passphrase) if guard.unlocked => encryption::open(&moved, passphrase).await,
        _ => Ok(Some(moved.clone())),
    };
    if size > guard.size {
        contents.clone()?;
        resize(&moved, size, passphrase.as_deref()).await?;
    }
    if guard.mounted
        && let Ok(Some(contents)) = contents
    {
        mounting::mount_again(&[contents]).await;
    }
    offset_of(&moved).await.map(Some)
}

async fn resize(block: &str, size: u64, passphrase: Option<&str>) -> Result<(), String> {
    match passphrase {
        Some(passphrase) => resize::encrypted::resize(block, size, passphrase).await,
        None => resize::resize(block, size, true).await,
    }
}

async fn change(
    block: &str,
    partition_type: Option<String>,
    name: Option<String>,
    flags: Option<Vec<u8>>,
    label: Option<String>,
) -> Result<(), String> {
    if let Some(kind) = partition_type {
        udisks::run(block, PARTITION, "SetType", &(kind.as_str(), no_options())).await?;
    }
    if let Some(name) = name {
        udisks::run(block, PARTITION, "SetName", &(name.as_str(), no_options())).await?;
    }
    if let Some(flags) = flags {
        set_flags(block, &flags).await?;
    }
    if let Some(label) = label {
        mounting::set_label(&labelled(block).await?, &label).await?;
    }
    Ok(())
}

async fn labelled(block: &str) -> Result<String, String> {
    let objects = udisks::objects().await?;
    if objects.get(block, FILESYSTEM).is_some() {
        return Ok(block.to_owned());
    }
    objects
        .get(block, ENCRYPTED)
        .and_then(|_| udisks::cleartext(&objects, block))
        .filter(|cleartext| objects.get(cleartext.path, FILESYSTEM).is_some())
        .map(|cleartext| cleartext.path.to_owned())
        .ok_or_else(|| t!(L10N, "disks-plan-no-file-system"))
}

async fn set_flags(block: &str, bits: &[u8]) -> Result<(), String> {
    let flags = bits
        .iter()
        .filter(|bit| **bit < 64)
        .fold(0_u64, |flags, bit| flags | 1 << bit);
    udisks::run(block, PARTITION, "SetFlags", &(flags, no_options())).await
}
