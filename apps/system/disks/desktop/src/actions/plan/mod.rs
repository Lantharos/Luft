pub mod moving;
mod places;
mod step;

use luft_disks::partitions::Place;
use luft_disks::resize;
use luft_i18n::t;
use luft_trust::drives::Leave;
use serde::{Deserialize, Serialize};
use specta::Type;

use super::encryption;
use super::hold::{self, Hold};
use super::permission::{self, unless_declined};
pub use crate::copying::partition::Stop;
use crate::l10n::L10N;
pub use moving::{InterruptedMove, MoveProgress};
use places::Places;
pub use step::{Change, Step};

/// Changes to the partitions of a drive, in the order they're made.
#[derive(Deserialize, Type)]
pub struct Plan {
    /// The drive, by its block.
    table: String,
    /// The partitions that are there before anything changes.
    partitions: Vec<Partition>,
    /// The encrypted partitions that get another size.
    encrypted: Vec<Opening>,
    steps: Vec<Step>,
}

#[derive(Deserialize, Type)]
#[serde(rename = "PlannedPartition")]
pub struct Partition {
    key: String,
    offset: u64,
}

/// An encrypted partition, and the passphrase that was typed for it.
#[derive(Deserialize, Type)]
pub struct Opening {
    key: String,
    passphrase: Option<String>,
}

#[derive(Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PlanProgress {
    /// The next step began.
    Began { step: u32 },
    /// A partition is being copied or moved.
    Copied(MoveProgress),
    /// A partition is somewhere else now, or just came to be.
    Placed { key: String, offset: u64 },
}

/// How a plan ended.
#[derive(Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Carried {
    Done,
    /// Somebody declined or stopped it before anything was changed.
    Unchanged,
    /// Nothing was changed, since a passphrase doesn't open its partition.
    WrongPassphrase {
        key: String,
    },
    /// Somebody stopped a copy. What came before it is done.
    Stopped,
    /// Somebody declined to give a password partway.
    Declined,
}

impl Plan {
    /// Reading or writing a drive from end to end takes a password on any of them.
    fn copies(&self) -> bool {
        self.steps.iter().any(|step| match &step.change {
            Change::Create { source, .. } => source.is_some(),
            Change::Place { offset, .. } => self
                .partitions
                .iter()
                .any(|partition| partition.key == step.key && partition.offset != *offset),
            _ => false,
        })
    }

    async fn ask(&self) -> Result<Option<Leave>, String> {
        if self.copies() {
            permission::ask().await.map(Some)
        } else {
            permission::ask_over(&self.table).await
        }
    }

    /// The first partition whose passphrase is wrong.
    async fn misses_passphrase(&self) -> Result<Option<String>, String> {
        for Opening { key, passphrase } in &self.encrypted {
            let passphrase = encryption::passphrase_for(key, passphrase.clone()).await;
            if !resize::encrypted::opens(key, &passphrase).await? {
                return Ok(Some(key.clone()));
            }
        }
        Ok(None)
    }
}

/// Carries out a plan one step after another, and tells how far it is.
pub async fn carry_out(
    plan: Plan,
    stop: &Stop,
    told: impl Fn(PlanProgress) + Clone + Send + 'static,
) -> Result<Carried, String> {
    let Some(_leave) = unless_declined(plan.ask().await)? else {
        return Ok(Carried::Unchanged);
    };
    match unless_declined(plan.misses_passphrase().await)? {
        None => return Ok(Carried::Unchanged),
        Some(Some(key)) => return Ok(Carried::WrongPassphrase { key }),
        Some(None) => {}
    }
    let _hold = Hold::take(&t!(L10N, "disks-hold-changing")).await;
    let mut places = Places::new(plan.table, plan.partitions, plan.encrypted);
    for (index, step) in (0..).zip(plan.steps) {
        told(PlanProgress::Began { step: index });
        let copies = step.copies();
        if unless_declined(step.run(&mut places, stop, &told).await)?.is_none() {
            return Ok(match index {
                0 => Carried::Unchanged,
                _ if copies => Carried::Stopped,
                _ => Carried::Declined,
            });
        }
    }
    Ok(Carried::Done)
}

/// Finishes a move that was cut short.
pub async fn finish_move(
    id: &str,
    told: impl Fn(MoveProgress) + Send + 'static,
) -> Result<(), String> {
    let _leave = permission::ask().await?;
    let reason = t!(L10N, "disks-hold-changing");
    hold::during(&reason, moving::finish(id, told)).await
}

/// The partition that starts at `place`, by its block.
pub async fn partition_at(place: &Place) -> Option<String> {
    place.block().await.ok()
}
