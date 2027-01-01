use std::slice;

use luft_i18n::t;
use serde::Deserialize;

use super::{Answer, answer};
use crate::Disks;
use crate::actions::formatting::{self, Format};
use crate::actions::guard::Guard;
use crate::actions::{drive, hold, permission};
use crate::l10n::L10N;
use crate::udisks::watch;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    Measure,
    Format {
        block: String,
        size: u64,
        older: bool,
        format: Format,
    },
    Remove {
        drive: String,
        block: String,
    },
    Test {
        drive: String,
        extended: bool,
    },
    StopTest {
        drive: String,
    },
}

pub async fn carry_out(disks: &Disks, request: Request) -> Answer {
    match request {
        Request::Measure => watch::measure(&disks.events).await,
        Request::Format {
            block,
            size,
            older,
            format,
        } => {
            Guard::spare(&block).await?;
            let _leave = permission::ask_over(slice::from_ref(&block)).await?;
            hold::during(
                &t!(L10N, "disks-hold-formatting"),
                formatting::format_drive(&block, size, older, &format),
            )
            .await?;
        }
        Request::Remove { drive, block } => drive::safely_remove(&drive, &block).await?,
        Request::Test { drive, extended } => drive::start_selftest(&drive, extended).await?,
        Request::StopTest { drive } => drive::stop_selftest(&drive).await?,
    }
    answer(())
}
