use std::pin::pin;
use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering};

use super::signals::bluez;
use futures_util::{StreamExt, stream};
use luft_app::Events;
use luft_app::dbus::objects;
use sabine::AppEvent;

use super::snapshot::Bluetooth;
use super::{actions, rfkill};

pub const CHANGED: AppEvent<Bluetooth> = AppEvent::new("bluetooth.changed");

static OPEN: AtomicBool = AtomicBool::new(false);
static FOLLOWED: AtomicBool = AtomicBool::new(false);
static STARTED: OnceLock<()> = OnceLock::new();

pub fn open(events: &Events) {
    OPEN.store(true, Ordering::Relaxed);
    STARTED.get_or_init(|| start(events.clone()));
}

pub fn close() {
    OPEN.store(false, Ordering::Relaxed);
}

pub fn follow(events: &Events, followed: bool) {
    FOLLOWED.store(followed, Ordering::Relaxed);
    STARTED.get_or_init(|| start(events.clone()));
}

fn start(events: Events) {
    luft_app::spawn(async move {
        let bluez = bluez()
            .await
            .inspect_err(|error| eprintln!("bluetooth: {error}"))
            .ok();
        let mut changes = pin!(stream::select(
            stream::iter(bluez).flatten(),
            rfkill::changes()
        ));
        while objects::settle(&mut changes).await {
            let open = OPEN.load(Ordering::Relaxed);
            if !open && !FOLLOWED.load(Ordering::Relaxed) {
                continue;
            }
            if let Ok(bluetooth) = super::bluetooth().await {
                if open && let Some(adapter) = &bluetooth.adapter {
                    actions::browse(adapter).await;
                }
                events.emit(CHANGED, bluetooth);
            }
        }
    });
}
