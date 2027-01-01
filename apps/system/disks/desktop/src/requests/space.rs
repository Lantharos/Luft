use serde::Deserialize;

use super::{Answer, answer, blocking};
use crate::Disks;
use crate::space::Cleanup;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    Scan {
        path: String,
    },
    ScanLuft,
    View {
        path: Vec<String>,
    },
    Trash {
        path: Vec<String>,
    },
    Show {
        path: Vec<String>,
        token: Option<String>,
    },
    Clean {
        what: Cleanup,
    },
    Stop,
}

pub async fn carry_out(disks: &Disks, request: Request) -> Answer {
    let (events, explorer) = (&disks.events, disks.explorer.clone());
    match request {
        Request::Scan { path } => answer(explorer.start(events, &path)?),
        Request::ScanLuft => answer(explorer.start_luft(events)?),
        Request::View { path } => answer(explorer.view(path)?),
        Request::Trash { path } => answer(blocking(move || explorer.trash(path)).await?),
        Request::Show { path, token } => answer(explorer.show(path, token.as_deref()).await?),
        Request::Clean { what } => answer(blocking(move || explorer.clean(what)).await?),
        Request::Stop => {
            explorer.stop();
            answer(())
        }
    }
}
