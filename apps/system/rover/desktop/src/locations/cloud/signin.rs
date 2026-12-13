use luft_accounts::client;
use luft_accounts::types::{Credentials, Provider, Service, Step};
use luft_app::launch;
use luft_app::{Commands, Empty, Events};
use sabine::SabineWindow;
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::app::events::CLOUD_SIGN_IN;

#[derive(Deserialize, Type)]
struct Session {
    session: String,
}

#[derive(Deserialize, Type)]
struct Page {
    url: String,
    token: Option<String>,
}

#[derive(Clone, Serialize, Type)]
pub struct SignInStep {
    session: String,
    step: Step,
}

pub fn announce(events: &Events, session: String, step: Step) {
    events.emit(CLOUD_SIGN_IN, SignInStep { session, step });
}

async fn sign_in_to_google(Empty {}: Empty) -> Result<String, String> {
    let credentials = Credentials {
        services: vec![Service::Files],
        ..Credentials::default()
    };
    client::sign_in(Provider::Google, &credentials).await
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command_async("cloud_sign_in_to_google", sign_in_to_google)
        .command_async("cloud_sign_in_step", |Session { session }| async move {
            client::step(&session).await
        })
        .command_async("cloud_cancel_sign_in", |Session { session }| async move {
            client::cancel(&session).await
        })
        .command_async(
            "cloud_open_sign_in_page",
            |Page { url, token }| async move {
                launch::open_async(&url, token.as_deref())
                    .await
                    .map_err(|error| error.to_string())
            },
        )
}
