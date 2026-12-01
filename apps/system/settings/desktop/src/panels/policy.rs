use std::sync::Once;

use luft_app::{Commands, Empty, Events};
use luft_policy::{Confined, Follow, Policy};
use sabine::{BridgeEvent, SabineWindow};
use serde::Serialize;
use specta::Type;

const POLICY_CHANGED: BridgeEvent<Policy> = BridgeEvent::new("policy.changed");

static WATCH: Once = Once::new();

/// How the organization confines the account Settings runs in.
#[derive(Serialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum Confinement {
    Kiosk,
    OneApp,
}

fn confinement() -> Option<Confinement> {
    if luft_policy::kiosk_unlocked(uzers::get_current_uid()) {
        return None;
    }
    let account = uzers::get_current_username()?;
    match Policy::load().confines(&account.to_string_lossy())? {
        Confined::Kiosk(_) => Some(Confinement::Kiosk),
        Confined::OneApp(_) => Some(Confinement::OneApp),
    }
}

async fn follow(events: Events) {
    if let Err(error) = announce(&events).await {
        eprintln!("Settings stopped following the policy: {error}");
    }
}

async fn announce(events: &Events) -> std::io::Result<()> {
    let mut policy = Follow::start()?;
    loop {
        events.emit(POLICY_CHANGED, policy.changed().await?.clone());
    }
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&POLICY_CHANGED)
        .with("policy", events, |events, Empty {}| {
            WATCH.call_once(|| {
                luft_app::spawn(follow(events.clone()));
            });
            Ok::<_, String>(Policy::load())
        })
        .command("confinement", |Empty {}| Ok::<_, String>(confinement()))
}
