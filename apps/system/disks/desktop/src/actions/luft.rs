use luft_app::Events;
use luft_disks::systems::luft::{self, Route};
use luft_trust::Outcome;
use serde::Serialize;
use specta::Type;

use super::guard::Guard;
use super::mounting;
use super::plan::moving;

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

pub async fn give(events: &Events, offset: u64) -> Result<Given, String> {
    match luft::route(offset).await? {
        Route::Ready => {}
        Route::Refused(reason) => return Err(reason),
        Route::Move { block, to, .. } => {
            let guard = Guard::volume(&block).await?;
            mounting::release(&block).await?;
            moving::shift(events, &block, to, guard.label()).await?;
        }
    }
    Ok(match luft::grow("").await? {
        Outcome::Done(bytes) => Given::Grown { bytes },
        Outcome::WrongKey(message) => Given::NeedsKey { message },
    })
}
