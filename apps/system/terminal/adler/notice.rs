//! Notifications about what happened in a terminal while nobody watched.

use std::collections::HashMap;
use std::future::ready;
use std::num::NonZeroUsize;
use std::time::Duration;

use futures_util::StreamExt;
use luft_app::dbus::{self, failed};
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use zbus::message::Type;
use zbus::{MatchRule, MessageStream, Variant};

use super::TERMINAL;
use crate::Sender;

const SERVICE: &str = "org.freedesktop.Notifications";
const PATH: &str = "/org/freedesktop/Notifications";
const APP: &str = "com.lantharos.terminal";
const WAIT_FOR_CLICK: Duration = Duration::from_secs(6 * 60 * 60);

/// What a notification says, in the words of the window.
#[derive(Deserialize)]
pub struct Notice {
    pub id: u32,
    pub title: String,
    pub body: String,
}

#[derive(Serialize)]
struct Shown {
    id: u32,
    notice: u32,
}

pub fn send(out: Sender, notice: Notice) {
    luft_app::spawn(async move {
        match notify(&notice).await {
            Ok((signals, shown)) => {
                let click = clicked(signals, shown);
                if let Ok(Some(token)) = tokio::time::timeout(WAIT_FOR_CLICK, click).await {
                    let id = notice.id;
                    out.send("terminal.show", &Shown { id, notice: shown });
                    out.present(Some(token));
                }
            }
            Err(error) => eprintln!("Couldn't show a notification: {error}"),
        }
    });
}

async fn notify(notice: &Notice) -> Result<(MessageStream, u32), String> {
    let connection = dbus::session().await?;
    let rule = MatchRule::builder()
        .msg_type(Type::Signal)
        .interface(SERVICE)
        .build()
        .map_err(failed)?;
    let signals = MessageStream::for_match_rule(rule, connection, NonZeroUsize::new(16))
        .await
        .map_err(failed)?;
    let hints: HashMap<&str, Variant> = HashMap::from([("desktop-entry", Variant::from(APP))]);
    let shown = connection
        .call_method(
            Some(SERVICE),
            PATH,
            Some(SERVICE),
            "Notify",
            &(
                t!(TERMINAL, "terminal-desktop-app-name"),
                0_u32,
                APP,
                &notice.title,
                &notice.body,
                vec!["default".to_owned(), t!(TERMINAL, "terminal-notice-show")],
                hints,
                -1_i32,
            ),
        )
        .await
        .and_then(|reply| reply.body().deserialize())
        .map_err(failed)?;
    Ok((signals, shown))
}

/// Waits until a notification is clicked, and gives the token to come forward with.
async fn clicked(signals: MessageStream, notice: u32) -> Option<String> {
    let mut signals = signals.filter_map(|message| ready(message.ok()));
    let mut token = String::new();
    while let Some(message) = signals.next().await {
        let header = message.header();
        let body = message.body();
        match header.member().map(|member| member.as_str()) {
            Some("ActivationToken") => {
                if let Ok((id, given)) = body.deserialize::<(u32, String)>()
                    && id == notice
                {
                    token = given;
                }
            }
            Some("ActionInvoked") => {
                if body
                    .deserialize::<(u32, String)>()
                    .is_ok_and(|(id, _)| id == notice)
                {
                    return Some(token);
                }
            }
            Some("NotificationClosed")
                if body
                    .deserialize::<(u32, u32)>()
                    .is_ok_and(|(id, _)| id == notice) =>
            {
                return None;
            }
            _ => {}
        }
    }
    None
}
