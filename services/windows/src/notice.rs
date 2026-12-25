use std::collections::HashMap;
use std::path::PathBuf;

use anyhow::{Context, Result};
use futures_util::StreamExt;
use luft_i18n::t;
use serde::Deserialize;
use zbus::Variant;
use zbus::proxy::MethodFlags;
use zbus::{Connection, Proxy};

use crate::L10N;
use crate::service::{NAME, PATH};

const NOTIFICATIONS: &str = "org.freedesktop.Notifications";
const NOTIFICATIONS_PATH: &str = "/org/freedesktop/Notifications";
const ACCEPT: &str = "accept";
const ICON: &str = "computer";
const FAST_STARTUP_SHOWN: &str = "luft/windows-notice";
const FAST_STARTUP_CHECKED: &str = "luft/windows-checked";
const CLOCK_SETTLED: &str = "luft/windows-clock";
const HARDWARE_CLOCK: &str = "/etc/adjtime";

enum Notice<'a> {
    FastStartup(&'a Installation),
    NotShutDown,
    Clock(&'a Installation),
}

struct Offer<'a> {
    device: &'a str,
    change: &'static str,
    action: String,
    done: String,
    failed: String,
}

impl<'a> Notice<'a> {
    fn record(&self) -> &'static str {
        match self {
            Self::FastStartup(_) | Self::NotShutDown => FAST_STARTUP_SHOWN,
            Self::Clock(_) => CLOCK_SETTLED,
        }
    }

    fn text(&self) -> (String, String) {
        match self {
            Self::FastStartup(_) => (
                t!(L10N, "notice-fast-startup-title"),
                t!(L10N, "notice-fast-startup"),
            ),
            Self::NotShutDown => (
                t!(L10N, "notice-not-shut-down-title"),
                t!(L10N, "notice-not-shut-down"),
            ),
            Self::Clock(_) => (t!(L10N, "notice-clock-title"), t!(L10N, "notice-clock")),
        }
    }

    fn offer(&self) -> Option<Offer<'a>> {
        match self {
            Self::FastStartup(windows) => Some(Offer {
                device: &windows.device,
                change: "fastStartupOff",
                action: t!(L10N, "notice-fast-startup-action"),
                done: t!(L10N, "notice-fast-startup-done"),
                failed: t!(L10N, "notice-fast-startup-failed"),
            }),
            Self::NotShutDown => None,
            Self::Clock(windows) => Some(Offer {
                device: &windows.device,
                change: "universalClock",
                action: t!(L10N, "notice-clock-action"),
                done: t!(L10N, "notice-clock-done"),
                failed: t!(L10N, "notice-clock-failed"),
            }),
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Status {
    after_hibernation: bool,
    installations: Vec<Installation>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Installation {
    device: String,
    hibernated: bool,
    mounted: bool,
    fast_startup: bool,
    universal_clock: bool,
}

impl Status {
    fn changeable(&self) -> impl Iterator<Item = &Installation> {
        self.installations
            .iter()
            .filter(|windows| !windows.hibernated && !windows.mounted)
    }

    fn fast_startup(&self) -> Option<Notice<'_>> {
        let fast_started =
            self.after_hibernation || self.installations.iter().any(|windows| windows.hibernated);
        self.changeable()
            .find(|windows| windows.fast_startup)
            .map(Notice::FastStartup)
            .or(fast_started.then_some(Notice::NotShutDown))
    }

    fn clock(&self) -> Option<Notice<'_>> {
        self.changeable()
            .find(|windows| !windows.universal_clock)
            .map(Notice::Clock)
    }

    fn clocks_agree(&self) -> bool {
        self.installations
            .iter()
            .all(|windows| windows.universal_clock)
    }
}

/// Whether Luft was told to keep the computer's clock in local time, like Windows does.
fn keeps_local_time() -> bool {
    std::fs::read_to_string(HARDWARE_CLOCK)
        .is_ok_and(|settings| settings.lines().nth(2) == Some("LOCAL"))
}

fn state(name: &str) -> Result<PathBuf> {
    let base = std::env::var_os("XDG_STATE_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/state")))
        .context("There's no home folder")?;
    Ok(base.join(name))
}

fn remember(name: &str) -> Result<()> {
    let path = state(name)?;
    std::fs::create_dir_all(path.parent().expect("state lives in a folder"))?;
    std::fs::write(path, "")?;
    Ok(())
}

pub fn run() -> Result<()> {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(notice())
}

async fn notice() -> Result<()> {
    let fast_startup_shown = state(FAST_STARTUP_SHOWN)?.exists();
    let clock_settled = state(CLOCK_SETTLED)?.exists();
    if fast_startup_shown && clock_settled {
        return Ok(());
    }
    let system = Connection::system().await?;
    let reply = system
        .call_method(Some(NAME), PATH, Some(NAME), "Status", &())
        .await?;
    let status: Status = serde_json::from_str(&reply.body().deserialize::<String>()?)?;
    let fast_startup = (!fast_startup_shown)
        .then(|| status.fast_startup())
        .flatten();
    if fast_startup.is_none() {
        remember(FAST_STARTUP_CHECKED)?;
    }
    let clock_settled = clock_settled || status.clocks_agree() || keeps_local_time();
    if clock_settled {
        remember(CLOCK_SETTLED)?;
    }
    let clock = (!clock_settled).then(|| status.clock()).flatten();
    match fast_startup.or(clock) {
        Some(notice) => show(&system, notice).await,
        None => Ok(()),
    }
}

async fn notify(
    notifications: &Proxy<'_>,
    (summary, body): (&str, &str),
    actions: &[&str],
    timeout: i32,
) -> zbus::Result<u32> {
    let hints = HashMap::<&str, Variant>::new();
    notifications
        .call(
            "Notify",
            &("Luft", 0u32, ICON, summary, body, actions, hints, timeout),
        )
        .await
}

async fn show(system: &Connection, notice: Notice<'_>) -> Result<()> {
    let session = Connection::session().await?;
    let notifications =
        Proxy::new(&session, NOTIFICATIONS, NOTIFICATIONS_PATH, NOTIFICATIONS).await?;
    let mut invoked = notifications.receive_signal("ActionInvoked").await?;
    let mut closed = notifications.receive_signal("NotificationClosed").await?;
    let (summary, body) = notice.text();
    let offer = notice.offer();
    let actions: Vec<&str> = offer
        .iter()
        .flat_map(|offer| [ACCEPT, offer.action.as_str()])
        .collect();
    let id = notify(&notifications, (&summary, &body), &actions, 0).await?;
    remember(notice.record())?;
    let Some(offer) = offer else {
        return Ok(());
    };
    loop {
        tokio::select! {
            Some(message) = invoked.next() => {
                let (notification, action): (u32, String) = message.body().deserialize()?;
                if notification == id && action == ACCEPT {
                    let outcome = change(system, &offer).await;
                    let text = match &outcome {
                        Ok(()) => (offer.done.as_str(), ""),
                        Err(error) => (offer.failed.as_str(), error.as_str()),
                    };
                    notify(&notifications, text, &[], -1).await?;
                    return Ok(());
                }
            }
            Some(message) = closed.next() => {
                let (notification, _reason): (u32, u32) = message.body().deserialize()?;
                if notification == id {
                    return Ok(());
                }
            }
            else => return Ok(()),
        }
    }
}

async fn change(system: &Connection, offer: &Offer<'_>) -> Result<(), String> {
    let windows = Proxy::new(system, NAME, PATH, NAME)
        .await
        .map_err(|error| error.to_string())?;
    windows
        .call_with_flags::<_, _, ()>(
            "Change",
            MethodFlags::ALLOW_INTERACTIVE_AUTH,
            &(offer.device, vec![offer.change]),
        )
        .await
        .map(drop)
        .map_err(|error| luft_dbus::explain(&error))
}
