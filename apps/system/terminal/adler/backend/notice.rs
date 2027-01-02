//! Notifications about what happened in a terminal while nobody watched.

use std::collections::HashMap;
use std::future::ready;
use std::num::NonZeroUsize;
use std::time::Duration;

use adler::{App, Event, command};
use futures_util::StreamExt;
use serde::Deserialize;
use zbus::message::Type;
use zbus::{Connection, MatchRule, MessageStream, Variant};

/// Someone wants to see the terminal that a notification was about.
pub static NOTICE_CLICKED: Event<u32> = Event::new("notice-clicked");

const SERVICE: &str = "org.freedesktop.Notifications";
const PATH: &str = "/org/freedesktop/Notifications";
const WAIT_FOR_CLICK: Duration = Duration::from_secs(6 * 60 * 60);

/// What a notification says, in the words of the window.
#[derive(Deserialize, adler::Type)]
pub struct Notice {
    /// The terminal it is about.
    id: u32,
    app: String,
    title: String,
    body: String,
    /// What to call the button that shows the terminal.
    show: String,
}

#[command]
pub fn send_notice(app: App, notice: Notice) -> adler::Result {
    let bus = app.bus().ok_or("there is no session bus")?.clone();
    adler::spawn(async move {
        match notify(&bus, app.id(), &notice).await {
            Ok((signals, shown)) => {
                let click = clicked(signals, shown);
                if let Ok(Some(token)) = tokio::time::timeout(WAIT_FOR_CLICK, click).await {
                    app.emit(&NOTICE_CLICKED, notice.id);
                    app.present_with(Some(token));
                }
            }
            Err(error) => eprintln!("Couldn't show a notification: {error}"),
        }
    });
    Ok(())
}

async fn notify(
    bus: &Connection,
    app: &str,
    notice: &Notice,
) -> zbus::Result<(MessageStream, u32)> {
    let rule = MatchRule::builder()
        .msg_type(Type::Signal)
        .interface(SERVICE)
        .build()?;
    let signals = MessageStream::for_match_rule(rule, bus, NonZeroUsize::new(16)).await?;
    let hints: HashMap<&str, Variant> = HashMap::from([("desktop-entry", Variant::from(app))]);
    let reply = bus
        .call_method(
            Some(SERVICE),
            PATH,
            Some(SERVICE),
            "Notify",
            &(
                &notice.app,
                0_u32,
                app,
                &notice.title,
                &notice.body,
                ["default", &notice.show],
                hints,
                -1_i32,
            ),
        )
        .await?;
    Ok((signals, reply.body().deserialize()?))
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
