use super::decode;
use crate::Sender;
use futures_util::StreamExt;
use luft_accounts::client::{self, Signal};
use luft_accounts::types::{Answer, Credentials, Provider, Service};
use luft_app::Empty;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::{
    online,
    sign_in::{self, fingerprints},
};
use std::pin::pin;
use tokio::sync::Mutex;

static READER: Mutex<()> = Mutex::const_new(());

async fn online(out: &Sender) {
    let accounts = match online::snapshot().await {
        Ok(snapshot) => online::OnlineAccounts::Ready { snapshot },
        Err(state) => state,
    };
    out.send("settings.accounts", &accounts);
}
async fn watch(out: &Sender) -> Result<(), String> {
    let mut signals = pin!(client::signals().await?);
    online(out).await;
    while let Some(signal) = signals.next().await {
        match signal {
            Signal::Step { session, step } => out.send(
                "settings.account.step",
                &json!({"session":session,"step":step}),
            ),
            Signal::Accounts | Signal::Drives => online(out).await,
            Signal::Folders(_) => (),
        }
    }
    Ok(())
}
async fn methods(out: &Sender) {
    out.send("settings.signin", &sign_in::methods(Empty {}).await.ok());
}
async fn prints(out: &Sender) {
    out.send(
        "settings.prints",
        &fingerprints::list(Empty {}).await.ok().flatten(),
    );
}
pub async fn observe(out: &Sender) -> Result<(), String> {
    out.send(
        "settings.signin.ways",
        &luft_policy::Policy::load().sign_in.ways,
    );
    let (result, _, _) = tokio::join!(watch(out), methods(out), prints(out));
    result
}
pub async fn stop() {
    let _reader = READER.lock().await;
    fingerprints::stop().await;
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Command {
    SignIn {
        provider: Provider,
        credentials: Credentials,
        account: Option<String>,
    },
    Step(String),
    Answer {
        session: String,
        answer: Answer,
    },
    Cancel(String),
    Open(online::Address),
    Rename {
        account: String,
        name: String,
    },
    Services {
        account: String,
        services: Vec<Service>,
        password: String,
    },
    Remove(online::AccountRemoval),
    FindKey,
    FindCard,
    AddKey(String),
    AddCard(String),
    RemoveKey(String),
    RemoveCard(String),
    Lock {
        id: String,
        lock: bool,
    },
    Enroll(String),
    Stop,
    Delete(String),
}
pub async fn run(command: Value, out: &Sender) -> Result<Value, String> {
    use Command::*;
    match decode(command)? {
        SignIn {
            provider,
            account,
            credentials,
        } => {
            let session = if let Some(account) = account {
                client::sign_in_again(&account, &credentials).await?
            } else {
                client::sign_in(provider, &credentials).await?
            };
            return Ok(json!(session));
        }
        Step(session) => return Ok(json!(client::step(&session).await?)),
        Answer { session, answer } => client::answer(&session, &answer).await?,
        Cancel(session) => client::cancel(&session).await?,
        Open(address) => online::open(address)?,
        Rename { account, name } => client::rename(&account, &name).await?,
        Services {
            account,
            services,
            password,
        } => client::set_services(&account, &services, &password).await?,
        Remove(target) => return Ok(json!(online::remove(target).await?)),
        FindKey => return Ok(json!(sign_in::find_key(Empty {}).await?)),
        FindCard => return Ok(json!(sign_in::find_card(Empty {}).await?)),
        Enroll(finger) => {
            let _reader = READER.lock().await;
            let events = out.clone();
            fingerprints::enroll(finger, move |progress| {
                events.send("settings.print.progress", &progress)
            })
            .await?;
        }
        Stop => {
            stop().await;
            prints(out).await;
        }
        Delete(finger) => {
            fingerprints::delete(finger).await?;
            prints(out).await;
        }
        AddKey(pin) => {
            let events = out.clone();
            let result = sign_in::enroll_key(pin, move |step| {
                events.send("settings.key.touch", &json!({"step":step}))
            })
            .await?;
            return refreshed(out, result).await;
        }
        AddCard(pin) => return refreshed(out, sign_in::add_card(pin).await?).await,
        RemoveKey(id) => return refreshed(out, sign_in::remove_key(id).await?).await,
        RemoveCard(id) => return refreshed(out, sign_in::remove_card(id).await?).await,
        Lock { id, lock } => return refreshed(out, sign_in::set_lock(id, lock).await?).await,
    }
    Ok(Value::Null)
}

async fn refreshed(out: &Sender, change: impl serde::Serialize) -> Result<Value, String> {
    methods(out).await;
    Ok(json!(change))
}
