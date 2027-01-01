use luft_disks::systems;
use luft_i18n::t;
use serde::Deserialize;

use super::{Answer, answer};
use crate::Disks;
use crate::actions::{hold, luft};
use crate::events::Event;
use crate::l10n::L10N;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    Remove { id: String },
    Grow { unlock: String },
    Gift { offset: u64 },
    Give { offset: u64 },
    GiveBack { block: String, size: u64 },
}

pub async fn carry_out(disks: &Disks, request: Request) -> Answer {
    let events = &disks.events;
    match request {
        Request::Remove { id } => answer(
            hold::during(
                &t!(L10N, "disks-hold-removing"),
                systems::remove(&id, |step| events.emit(Event::Removing(step))),
            )
            .await?,
        ),
        Request::Grow { unlock } => answer(systems::luft::grow(&unlock).await?),
        Request::Gift { offset } => answer(systems::luft::preview(offset).await?),
        Request::Give { offset } => answer(
            hold::during(&t!(L10N, "disks-hold-changing"), luft::give(events, offset)).await?,
        ),
        Request::GiveBack { block, size } => answer(systems::give_back(&block, size).await?),
    }
}
