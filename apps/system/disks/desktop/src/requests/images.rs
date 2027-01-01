use std::path::PathBuf;

use serde::Deserialize;

use super::{Answer, answer};
use crate::Disks;
use crate::actions::guard::Guard;
use crate::images;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    Folder,
    ChooseFolder { folder: PathBuf },
    Choose,
    Save { block: String, path: PathBuf },
    Write { block: String, path: PathBuf },
    Cancel,
}

pub async fn carry_out(disks: &Disks, request: Request) -> Answer {
    let Disks {
        events, imaging, ..
    } = disks;
    match request {
        Request::Folder => return answer(images::default_folder()),
        Request::ChooseFolder { folder } => return answer(images::choose_folder(&folder).await?),
        Request::Choose => return answer(images::choose().await?),
        Request::Save { block, path } => {
            Guard::spare(&block).await?;
            imaging.save(events, &block, &path).await?;
        }
        Request::Write { block, path } => {
            Guard::spare(&block).await?;
            imaging.write(events, &block, &path).await?;
        }
        Request::Cancel => imaging.cancel(),
    }
    answer(())
}
