use crate::l10n::L10N;
use luft_app::dbus::objects::Objects;
use luft_disks::partitions;
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use zbus::Variant;

use super::journal::Move;
use crate::udisks::{self, BLOCK, PARTITION, TABLE, no_options};

#[derive(Serialize, Deserialize)]
pub struct Entry {
    pub offset: u64,
    pub size: u64,
    pub(super) kind: String,
    pub(super) name: String,
    pub(super) uuid: String,
    pub(super) flags: u64,
    pub(super) gpt: bool,
    /// Whether it's inside an extended partition, where it can leave others without their place.
    #[serde(default)]
    pub(super) logical: bool,
}

pub struct Found {
    pub table: String,
    old: Option<String>,
    new: Option<String>,
    /// Whether no other partition is where it was, and where it's going.
    clear: (bool, bool),
}

impl Found {
    pub fn fits(&self, plan: &Move, copied: u64) -> bool {
        let (old, new) = self.clear;
        self.old.is_some()
            || (copied == plan.body() && (self.new.is_some() || new))
            || (plan.entry.logical && old && new)
    }
}

pub async fn plan(block: &str, to: u64, label: &str) -> Result<(String, Move), String> {
    let objects = udisks::objects().await?;
    let partition = objects
        .get(block, PARTITION)
        .ok_or_else(|| t!(L10N, "disks-partition-gone"))?;
    let table = partition
        .link("Table")
        .ok_or_else(|| t!(L10N, "disks-partition-no-table"))?;
    let gpt = objects
        .get(&table, TABLE)
        .and_then(|table| table.get::<String>("Type"))
        .is_some_and(|kind| kind == "gpt");
    let drive = objects
        .get(&table, BLOCK)
        .ok_or_else(|| t!(L10N, "disks-drive-gone"))?;
    let plan = Move {
        drive: drive.get("Id").unwrap_or_default(),
        drive_size: drive.get("Size").unwrap_or(0),
        label: label.to_owned(),
        entry: Entry {
            offset: partition.get("Offset").unwrap_or(0),
            size: partition.get("Size").unwrap_or(0),
            kind: partition.get("Type").unwrap_or_default(),
            name: partition.get("Name").unwrap_or_default(),
            uuid: partition.get("UUID").unwrap_or_default(),
            flags: partition.get("Flags").unwrap_or(0),
            gpt,
            logical: partition.flag("IsContained"),
        },
        to,
    };
    Ok((table, plan))
}

pub fn find(objects: &Objects, plan: &Move) -> Option<Found> {
    let table = objects.implementing(TABLE).find(|table| {
        objects.get(table.path, BLOCK).is_some_and(|block| {
            block.get::<String>("Id").unwrap_or_default() == plan.drive
                && block.get::<u64>("Size") == Some(plan.drive_size)
        })
    })?;
    let size = plan.entry.size;
    let spans: Vec<(&str, u64, u64)> = objects
        .implementing(PARTITION)
        .filter(|partition| partition.link("Table").as_deref() == Some(table.path))
        .filter(|partition| !partition.flag("IsContainer"))
        .map(|partition| {
            (
                partition.path,
                partition.get("Offset").unwrap_or(0),
                partition.get("Size").unwrap_or(0),
            )
        })
        .collect();
    let at = |offset: u64| {
        spans
            .iter()
            .find(|span| span.1 == offset && span.2 == size)
            .map(|span| span.0.to_owned())
    };
    let clear = |offset: u64| {
        spans
            .iter()
            .all(|span| span.1 + span.2 <= offset || offset + size <= span.1)
    };
    Some(Found {
        table: table.path.to_owned(),
        old: at(plan.entry.offset),
        new: at(plan.to),
        clear: (clear(plan.entry.offset), clear(plan.to)),
    })
}

async fn create(table: &str, entry: &Entry, offset: u64) -> Result<String, String> {
    let mut options = no_options();
    if entry.gpt && !entry.uuid.is_empty() {
        options.insert("partition-uuid", Variant::from(entry.uuid.as_str()));
    }
    let name = if entry.gpt { entry.name.as_str() } else { "" };
    let created = udisks::created(
        table,
        TABLE,
        "CreatePartition",
        &(offset, entry.size, entry.kind.as_str(), name, options),
    )
    .await?;
    if entry.flags != 0 {
        udisks::run(
            &created,
            PARTITION,
            "SetFlags",
            &(entry.flags, no_options()),
        )
        .await?;
    }
    Ok(created)
}

async fn found(plan: &Move) -> Result<Found, String> {
    find(&udisks::objects().await?, plan).ok_or_else(|| t!(L10N, "disks-drive-gone"))
}

/// Takes a partition that's inside an extended one out of the table, which is kept right before
/// each of them and would be overwritten.
pub async fn lift(plan: &Move) -> Result<(), String> {
    if let (true, Some(old)) = (plan.entry.logical, found(plan).await?.old) {
        partitions::take_out(&old, no_options()).await?;
    }
    Ok(())
}

/// Leaves the partition in the table at `offset` only, which is where it was or where it's going.
pub async fn settle(plan: &Move, offset: u64) -> Result<String, String> {
    let found = found(plan).await?;
    let (here, elsewhere) = if offset == plan.to {
        (found.new, found.old)
    } else {
        (found.old, found.new)
    };
    if let Some(elsewhere) = elsewhere {
        partitions::take_out(&elsewhere, no_options()).await?;
    }
    match here {
        Some(here) => Ok(here),
        None => create(&found.table, &plan.entry, offset).await,
    }
}
