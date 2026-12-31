use std::sync::OnceLock;

use futures_util::StreamExt;
use luft_app::{Commands, Empty, Events, dbus};
use luft_fingerprint::EnrollProgress;
use luft_security_keys::SignInChange;
use sabine::{AppEvent, SabineWindow};
use serde::Deserialize;
use zbus::message::Type;
use zbus::{MatchRule, MessageStream};

use crate::installer::{self, INSTALLER};

const PROGRESS: AppEvent<EnrollProgress> = AppEvent::new("fingerprint.enroll");
const TOUCH: AppEvent<u32> = AppEvent::new("security-key.touch");
const STATUS: &str = "FingerprintStatus";

static LISTENING: OnceLock<()> = OnceLock::new();

#[derive(Deserialize, specta::Type)]
struct Finger {
    finger: String,
}

#[derive(Deserialize, specta::Type)]
struct Pin {
    pin: String,
}

async fn listen(events: Events) {
    let Ok(system) = dbus::system().await else {
        return;
    };
    let Ok(rule) = MatchRule::builder()
        .msg_type(Type::Signal)
        .sender(INSTALLER.name)
        .interface(INSTALLER.interface)
        .member(STATUS)
        .build()
    else {
        return;
    };
    let Ok(mut messages) = MessageStream::for_match_rule(rule, system, None).await else {
        return;
    };
    while let Some(message) = messages.next().await {
        if let Ok((result, done)) =
            message.and_then(|message| message.body().deserialize::<(String, bool)>())
        {
            events.emit(PROGRESS, EnrollProgress { result, done });
        }
    }
}

async fn enroll(events: Events, Finger { finger }: Finger) -> Result<(), String> {
    LISTENING.get_or_init(|| {
        luft_app::spawn(listen(events));
    });
    installer::call("EnrollFingerprint", &(finger,)).await
}

async fn enroll_security_key(pin: String) -> zbus::Result<String> {
    INSTALLER.change("EnrollSecurityKey", &(pin,)).await
}

async fn add_security_key(events: Events, Pin { pin }: Pin) -> Result<SignInChange, String> {
    luft_security_keys::enroll(pin, enroll_security_key, move |step| {
        events.emit(TOUCH, step);
    })
    .await
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&TOUCH)
        .command_async("security_key_find", |Empty {}| luft_security_keys::find())
        .with_async("security_key_add", events, add_security_key)
        .command_async("fingerprint_list", |Empty {}| luft_fingerprint::list())
        .bridge_event(&PROGRESS)
        .with_async("fingerprint_enroll", events, enroll)
        .command_async("fingerprint_stop", |Empty {}| async {
            installer::call::<_, ()>("StopFingerprint", &()).await
        })
}
