use luft_disks::partitions::{self, Place};
use luft_disks::resize;
use luft_i18n::t;
use serde::Deserialize;
use specta::Type;

use super::places::Places;
use super::{PlanProgress, Stop, moving};
use crate::actions::formatting::{self, Format};
use crate::actions::guard::Guard;
use crate::actions::{encryption, mounting};
use crate::copying::partition::{self, Copy};
use crate::l10n::L10N;
use crate::udisks::{self, ENCRYPTED, FILESYSTEM, PARTITION, TABLE, no_options};

/// One change to the partition that goes by `key` in the plan.
#[derive(Deserialize, Type)]
#[serde(rename = "PlanStep")]
pub struct Step {
    pub key: String,
    #[serde(flatten)]
    pub change: Change,
}

#[derive(Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[serde(rename = "PlanChange")]
pub enum Change {
    Create {
        offset: u64,
        size: u64,
        r#type: String,
        name: String,
        flags: Vec<u8>,
        filesystem: String,
        label: String,
        /// The partition it becomes a copy of.
        source: Option<Place>,
    },
    Delete,
    Place {
        offset: u64,
        size: u64,
    },
    Format {
        filesystem: String,
        label: String,
    },
    Change {
        r#type: Option<String>,
        name: Option<String>,
        flags: Option<Vec<u8>>,
        label: Option<String>,
    },
}

impl Step {
    pub fn copies(&self) -> bool {
        matches!(
            self.change,
            Change::Create {
                source: Some(_),
                ..
            }
        )
    }

    pub async fn run(
        self,
        places: &mut Places,
        stop: &Stop,
        told: &(impl Fn(PlanProgress) + Clone + Send + 'static),
    ) -> Result<(), String> {
        let Self { key, change } = self;
        let copied = {
            let told = told.clone();
            move |progress| told(PlanProgress::Copied(progress))
        };
        let placed = match change {
            Change::Create {
                offset,
                size,
                r#type,
                name,
                label,
                source: Some(source),
                ..
            } => {
                let copy = Copy {
                    source: places.now(source),
                    table: places.table.clone(),
                    offset,
                    size,
                    partition_type: r#type,
                    name,
                    label,
                };
                Some(partition::copy(copy, stop, copied).await?)
            }
            Change::Create {
                offset,
                size,
                r#type,
                name,
                flags,
                filesystem,
                label,
                source: None,
            } => {
                let contents = (!filesystem.is_empty())
                    .then(|| Format::plain(&filesystem, label))
                    .transpose()?;
                let table = &places.table;
                Some(create(table, (offset, size), (&r#type, &name), &flags, contents).await?)
            }
            Change::Delete => {
                let block = changeable(places, &key).await?;
                partitions::delete(&block).await?;
                None
            }
            Change::Place { offset, size } => {
                let block = places.block(&key).await?;
                place(&block, offset, size, places.typed(&key), copied).await?
            }
            Change::Format { filesystem, label } => {
                let block = changeable(places, &key).await?;
                formatting::format_partition(&block, &Format::plain(&filesystem, label)?).await?;
                None
            }
            Change::Change {
                r#type,
                name,
                flags,
                label,
            } => {
                let block = changeable(places, &key).await?;
                alter(&block, r#type, name, flags, label).await?;
                None
            }
        };
        if let Some(block) = placed {
            let offset = offset_of(&block).await?;
            places.put(&key, offset);
            told(PlanProgress::Placed { key, offset });
        }
        Ok(())
    }
}

async fn changeable(places: &Places, key: &str) -> Result<String, String> {
    let block = places.block(key).await?;
    Guard::volume(&block).await?.changeable()?;
    Ok(block)
}

/// Where a partition came to be, which can be a little after where it was asked to.
async fn offset_of(block: &str) -> Result<u64, String> {
    Place::of(&udisks::objects().await?, block).map(|place| place.offset)
}

async fn create(
    table: &str,
    (offset, size): (u64, u64),
    (kind, name): (&str, &str),
    flags: &[u8],
    contents: Option<Format>,
) -> Result<String, String> {
    Guard::table(table).await?.free(offset, size)?;
    let created = match contents {
        Some(format) => formatting::create(table, (offset, size), (kind, name), &format).await?,
        None => {
            let asked = (offset, size, kind, name, no_options());
            udisks::created(table, TABLE, "CreatePartition", &asked).await?
        }
    };
    if !flags.is_empty() {
        set_flags(&created, flags).await?;
    }
    Ok(created)
}

/// Resizes and moves a partition, and returns it when it's somewhere else now.
async fn place(
    block: &str,
    offset: u64,
    size: u64,
    passphrase: Option<String>,
    told: impl Fn(moving::MoveProgress) + Send + 'static,
) -> Result<Option<String>, String> {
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
    let moved = moving::shift(block, offset, guard.label(), told).await?;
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
    Ok(Some(moved))
}

async fn resize(block: &str, size: u64, passphrase: Option<&str>) -> Result<(), String> {
    match passphrase {
        Some(passphrase) => resize::encrypted::resize(block, size, passphrase).await,
        None => resize::resize(block, size, true).await,
    }
}

async fn alter(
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
