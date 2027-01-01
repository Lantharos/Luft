use std::slice;

use gio::prelude::*;
use luft_disks::{mounting, partitions, resize};
use luft_i18n::t;
use serde::Deserialize;

use super::{Answer, answer};
use crate::actions::checking;
use crate::actions::formatting::{self, Format};
use crate::actions::guard::Guard;
use crate::actions::{hold, permission};
use crate::l10n::L10N;

#[derive(Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Request {
    Mount {
        block: String,
    },
    Unmount {
        block: String,
    },
    Open {
        path: String,
        token: Option<String>,
    },
    Rename {
        block: String,
        label: String,
    },
    Startup {
        block: String,
        directory: Option<String>,
        read_only: bool,
    },
    Check {
        block: String,
    },
    Repair {
        block: String,
    },
    Format {
        block: String,
        format: Format,
    },
    Delete {
        block: String,
    },
}

fn open(path: &str, token: Option<&str>) -> Result<(), String> {
    let uri = gio::File::for_path(path).uri();
    luft_app::launch::open(&uri, token).map_err(|error| error.to_string())
}

pub async fn carry_out(request: Request) -> Answer {
    match request {
        Request::Mount { block } => return answer(mounting::mount(&block).await?),
        Request::Unmount { block } => mounting::unmount(&block).await?,
        Request::Open { path, token } => open(&path, token.as_deref())?,
        Request::Rename { block, label } => mounting::set_label(&block, &label).await?,
        Request::Startup {
            block,
            directory,
            read_only,
        } => mounting::set_startup(&block, directory.as_deref(), read_only).await?,
        Request::Check { block } => {
            return answer(checking::offline(&block, checking::check(&block)).await?);
        }
        Request::Repair { block } => {
            checking::offline(&block, resize::repair(&block)).await?;
        }
        Request::Format { block, format } => {
            Guard::spare(&block).await?;
            let _leave = permission::ask_over(slice::from_ref(&block)).await?;
            hold::during(
                &t!(L10N, "disks-hold-formatting"),
                formatting::format_volume(&block, &format),
            )
            .await?;
        }
        Request::Delete { block } => {
            Guard::volume(&block).await?.changeable()?;
            partitions::delete(&block).await?;
        }
    }
    answer(())
}
