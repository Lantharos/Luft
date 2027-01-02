use luft_disks::systems::{self, luft};
pub use luft_disks::systems::{Removed, Step, System, find, give_back};
use luft_i18n::t;
use luft_trust::Outcome;
use serde::Serialize;
use specta::Type;

use super::guard::Guard;
use super::plan::moving::{self, MoveProgress};
use super::{hold, mounting};
use crate::l10n::L10N;
pub use luft::{Gift, grow, preview};

#[derive(Serialize, Type)]
#[serde(
    rename = "LuftGiven",
    tag = "kind",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub enum Given {
    Grown { bytes: u64 },
    NeedsKey { message: String },
}

/// Removes another system, and tells each step as it begins.
pub async fn remove(id: &str, told: impl Fn(Step)) -> Result<Removed, String> {
    hold::during(&t!(L10N, "disks-hold-removing"), systems::remove(id, told)).await
}

/// Gives the free space at `offset` to Luft, and tells how much is copied of a partition that's
/// in the way.
pub async fn give(
    offset: u64,
    told: impl Fn(MoveProgress) + Send + 'static,
) -> Result<Given, String> {
    hold::during(&t!(L10N, "disks-hold-changing"), async move {
        match luft::route(offset).await? {
            luft::Route::Ready => {}
            luft::Route::Refused(reason) => return Err(reason),
            luft::Route::Move { block, to, .. } => {
                let guard = Guard::volume(&block).await?;
                mounting::release(&block).await?;
                moving::shift(&block, to, guard.label(), told).await?;
            }
        }
        Ok(match luft::grow("").await? {
            Outcome::Done(bytes) => Given::Grown { bytes },
            Outcome::WrongKey(message) => Given::NeedsKey { message },
        })
    })
    .await
}
