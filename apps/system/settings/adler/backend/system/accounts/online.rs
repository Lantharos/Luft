use std::pin::pin;

use adler::{App, Builder, Event, Topic, Type, command, commands, events, topics};
use futures_util::StreamExt;
use luft_accounts::client::{self, Signal};
use luft_accounts::types::{Answer, Credentials, Provider, Service, Step};
use serde::Serialize;
use settings_lib::online::{self as accounts, OnlineAccounts, Removal};

use super::super::super::{following, outside};

/// The accounts on the web, unless nothing keeps them.
static ONLINE_ACCOUNTS: Topic<Option<OnlineAccounts>> = Topic::new("online-accounts");
/// Signing in to an account got further.
static SIGN_IN_STEP: Event<SignInStep> = Event::new("sign-in-step");

#[derive(Serialize, Type)]
struct SignInStep {
    session: String,
    step: Step,
}

pub async fn follow(app: &App) {
    following(app, &ONLINE_ACCOUNTS, async {
        let mut signals = pin!(client::signals().await?);
        app.send(&ONLINE_ACCOUNTS, &Some(accounts::accounts().await));
        while let Some(signal) = signals.next().await {
            match signal {
                Signal::Step { session, step } => {
                    app.emit(&SIGN_IN_STEP, SignInStep { session, step });
                }
                Signal::Accounts | Signal::Drives => {
                    app.send(&ONLINE_ACCOUNTS, &Some(accounts::accounts().await));
                }
                Signal::Folders(_) => {}
            }
        }
        Ok(())
    })
    .await;
}

/// Starts signing in to a new account, or to one that needs it again, and gives the session
/// whose steps follow.
#[command]
async fn start_sign_in(
    provider: Provider,
    credentials: Credentials,
    account: Option<String>,
) -> Result<String, String> {
    match account {
        Some(account) => client::sign_in_again(&account, &credentials).await,
        None => client::sign_in(provider, &credentials).await,
    }
}

/// How far signing in got.
#[command]
async fn read_sign_in(session: String) -> Result<Step, String> {
    client::step(&session).await
}

#[command]
async fn answer_sign_in(session: String, answer: Answer) -> Result<(), String> {
    client::answer(&session, &answer).await
}

#[command]
async fn cancel_sign_in(session: String) -> Result<(), String> {
    client::cancel(&session).await
}

/// Opens the page to sign in on.
#[command]
async fn open_sign_in(app: App, url: String) -> Result<(), String> {
    accounts::open(&url, app.activation_token().await.as_deref())
}

#[command]
async fn rename_account(account: String, name: String) -> Result<(), String> {
    client::rename(&account, &name).await
}

/// Chooses what an account is used for, with a password when a service needs its own.
#[command]
async fn set_account_services(
    account: String,
    services: Vec<Service>,
    password: String,
) -> Result<(), String> {
    client::set_services(&account, &services, &password).await
}

/// Removes an account, unless files on this computer may not have reached the cloud yet.
#[command]
async fn remove_account(account: String, discard_unsynced: bool) -> Result<Removal, String> {
    accounts::remove(&account, discard_unsynced).await
}

pub fn online(app: Builder) -> Builder {
    app.commands(outside(commands![
        start_sign_in,
        read_sign_in,
        answer_sign_in,
        cancel_sign_in,
        open_sign_in,
        rename_account,
        set_account_services,
        remove_account,
    ]))
    .topics(topics![ONLINE_ACCOUNTS])
    .events(events![SIGN_IN_STEP])
}
