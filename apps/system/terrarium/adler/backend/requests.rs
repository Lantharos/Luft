//! What the interface asks for, one answer to each.

use luft_app::portal::{self, Filter};
use luft_i18n::t;
use luft_machines::client::{self, Refused};
use luft_machines::types::{Change, NewMachine};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use terrarium_lib::host;

use super::{TERRARIUM, screen};
use crate::Sender;

const DISCS: [&str; 2] = ["*.iso", "*.img"];

#[derive(Deserialize)]
pub struct Asked {
    ticket: u32,
    #[serde(flatten)]
    request: Request,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum Request {
    Host,
    ChooseDisc,
    Create {
        machine: NewMachine,
    },
    Change {
        id: String,
        change: Change,
    },
    Delete {
        id: String,
    },
    Fork {
        id: String,
        name: String,
    },
    ForkSnapshot {
        id: String,
        snapshot: String,
        name: String,
    },
    TakeOver {
        id: String,
    },
    Start {
        id: String,
    },
    Stop {
        id: String,
        force: bool,
    },
    Restart {
        id: String,
    },
    Pause {
        id: String,
    },
    Resume {
        id: String,
    },
    Sleep {
        id: String,
    },
    Snapshot {
        id: String,
        name: String,
    },
    Restore {
        id: String,
        snapshot: String,
    },
    DeleteSnapshot {
        id: String,
        snapshot: String,
    },
    TypePassword {
        id: String,
    },
}

#[derive(Serialize)]
struct Answer {
    ticket: u32,
    value: Option<Value>,
    error: Option<String>,
}

pub fn answer(out: Sender, Asked { ticket, request }: Asked) {
    luft_app::spawn(async move {
        let (value, error) = match carry_out(&out, request).await {
            Ok(value) => (Some(value), None),
            Err(error) => (None, Some(error)),
        };
        out.send(
            "terrarium.answer",
            &Answer {
                ticket,
                value,
                error,
            },
        );
    });
}

fn said<T: Serialize>(answer: Result<T, Refused>) -> Result<Value, String> {
    answer
        .map(|value| serde_json::to_value(value).expect("answers always serialize"))
        .map_err(|refused| refused.to_string())
}

async fn carry_out(out: &Sender, request: Request) -> Result<Value, String> {
    match request {
        Request::Host => said(Ok(host::host().await)),
        Request::ChooseDisc => choose_disc().await.map(Value::from),
        Request::Create { machine } => said(client::create(&machine).await),
        Request::Change { id, change } => said(client::change(&id, &change).await),
        Request::Delete { id } => said(client::delete(&id).await),
        Request::Fork { id, name } => said(client::fork(&id, &name).await),
        Request::ForkSnapshot { id, snapshot, name } => {
            said(client::fork_snapshot(&id, &snapshot, &name).await)
        }
        Request::TakeOver { id } => said(client::take_over(&id).await),
        Request::Start { id } => said(client::start(&id).await),
        Request::Stop { id, force } => said(client::stop(&id, force).await),
        Request::Restart { id } => said(client::restart(&id).await),
        Request::Pause { id } => said(client::pause(&id).await),
        Request::Resume { id } => said(client::resume(&id).await),
        Request::Sleep { id } => said(client::sleep(&id).await),
        Request::Snapshot { id, name } => said(client::snapshot(&id, &name).await),
        Request::Restore { id, snapshot } => said(client::restore(&id, &snapshot).await),
        Request::DeleteSnapshot { id, snapshot } => {
            said(client::delete_snapshot(&id, &snapshot).await)
        }
        Request::TypePassword { id } => said(type_password(out, &id).await),
    }
}

/// Types the password of the machine's account where its system asks for it.
async fn type_password(out: &Sender, id: &str) -> Result<(), Refused> {
    if let Some(account) = client::machine(id).await?.account {
        client::type_text(id, &account.password).await?;
        screen::hold(out);
    }
    Ok(())
}

async fn choose_disc() -> Result<Option<String>, String> {
    let filter = Filter {
        name: &t!(TERRARIUM, "terrarium-disc-images"),
        patterns: DISCS.map(str::to_owned).to_vec(),
    };
    let Some(uri) = portal::open_file(&t!(TERRARIUM, "terrarium-pick-disc"), filter).await? else {
        return Ok(None);
    };
    portal::uri_path(&uri)
        .map(|path| Some(path.to_string_lossy().into_owned()))
        .ok_or_else(|| t!(TERRARIUM, "terrarium-disc-not-local"))
}
