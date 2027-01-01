use luft_i18n::t;
use serde::Deserialize;

use super::{Answer, answer};
use crate::Disks;
use crate::actions::hold;
use crate::actions::plan::{self, PlanStep, moving};
use crate::l10n::L10N;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    Step { step: PlanStep },
    FinishMove { id: String },
}

pub async fn carry_out(disks: &Disks, request: Request) -> Answer {
    let reason = t!(L10N, "disks-hold-changing");
    match request {
        Request::Step { step } => {
            answer(hold::during(&reason, plan::run(&disks.events, step)).await?)
        }
        Request::FinishMove { id } => {
            answer(hold::during(&reason, moving::finish(&disks.events, &id)).await?)
        }
    }
}
