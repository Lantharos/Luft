use luft_disks::partitions::Place;
use luft_i18n::t;
use serde::Deserialize;

use super::{Answer, answer};
use crate::Disks;
use crate::actions::plan::underway::Opening;
use crate::actions::plan::{self, PlanStep, moving};
use crate::actions::{hold, permission};
use crate::l10n::L10N;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    Begin {
        blocks: Vec<String>,
        copies: bool,
        encrypted: Vec<Opening>,
    },
    Step {
        step: PlanStep,
    },
    StopCopy,
    End {
        shown: Option<Place>,
    },
    FinishMove {
        id: String,
    },
}

pub async fn carry_out(disks: &Disks, request: Request) -> Answer {
    match request {
        Request::Begin {
            blocks,
            copies,
            encrypted,
        } => answer(disks.underway.begin(&blocks, copies, encrypted).await?),
        Request::End { shown } => {
            disks.underway.end().await;
            answer(match shown {
                Some(place) => place.block().await.ok(),
                None => None,
            })
        }
        Request::Step { step } => answer(plan::run(&disks.events, &disks.stop, step).await?),
        Request::StopCopy => {
            disks.stop.now();
            answer(())
        }
        Request::FinishMove { id } => {
            let _leave = permission::ask().await?;
            let reason = t!(L10N, "disks-hold-changing");
            answer(hold::during(&reason, moving::finish(&disks.events, &id)).await?)
        }
    }
}
