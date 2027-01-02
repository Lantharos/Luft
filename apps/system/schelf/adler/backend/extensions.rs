use std::cell::RefCell;

use adler::{App, Event, State, Topic, Type, command};
use futures_util::StreamExt;
use gio::prelude::*;
use luft_dbus::{failed, runtime};
use luft_policy::Policy;
use schelf_lib::extensions::{self, Extension, ExtensionSettingValue, PageSection, unreviewed};
use serde::{Deserialize, Serialize};
use settings_lib::protection::developer;
use tokio::task::JoinHandle;

use super::{lasting, preview};

const SETTINGS: &str = "com.lantharos.luft";
const ARRANGED: &str = "taskbar-arrangement";

/// The parts of the taskbar, each with what's in it in order.
type Arrangement = Vec<(String, Vec<String>)>;

/// The extensions on this computer, and which others may be added.
#[derive(Serialize, Type, Default)]
pub struct Roster {
    extensions: Vec<Extension>,
    /// Why there's no list, when the desktop doesn't give one.
    problem: Option<String>,
    /// Whether the computer is set up to develop extensions.
    developer: bool,
    /// Whether the organization allows ones no store reviewed.
    allowed: bool,
    /// Whether extensions can be added to run inside Luft.
    add: bool,
}

/// The extensions, while they're watched.
pub static EXTENSIONS: Topic<Roster> = Topic::new("extensions");

/// What's where on the taskbar, while extensions are watched.
pub static ARRANGEMENT: Topic<Arrangement> = Topic::new("taskbarArrangement");

/// The page of the extension with this id shows something else now.
pub static PAGE_CHANGED: Event<String> = Event::new("extensionPageChanged");

struct Watch {
    roster: JoinHandle<()>,
    _arrangement: gio::Settings,
}

impl Drop for Watch {
    fn drop(&mut self) {
        self.roster.abort();
    }
}

#[derive(Default)]
pub struct Extensions(RefCell<Option<Watch>>);

pub fn start(app: &App) {
    app.manage(Extensions::default());
}

async fn observe(app: &App) -> Result<(), String> {
    const GONE: &str = "Extensions disconnected";
    let proxy = extensions::proxy().await?;
    let mut changes = proxy
        .receive_signal("ExtensionsChanged")
        .await
        .map_err(failed)?;
    let mut pages = proxy.receive_signal("PageChanged").await.map_err(failed)?;
    let developer = developer::read().await.ok().flatten().unwrap_or(false);
    let add = extensions::can_add();
    loop {
        let roster = Roster {
            extensions: extensions::list().await?,
            problem: None,
            developer,
            allowed: Policy::load().extensions.unreviewed,
            add,
        };
        app.send(&EXTENSIONS, &roster);
        loop {
            tokio::select! {
                change = changes.next() => {
                    change.ok_or(GONE)?;
                    break;
                }
                change = pages.next() => {
                    if let Ok((id,)) = change.ok_or(GONE)?.body().deserialize::<(String,)>() {
                        app.emit(&PAGE_CHANGED, id);
                    }
                }
            }
        }
    }
}

fn watch(app: &App) -> Watch {
    let arrangement = gio::Settings::new(SETTINGS);
    let show = {
        let app = app.clone();
        move |settings: &gio::Settings, key: &str| {
            app.send(&ARRANGEMENT, &settings.get::<Arrangement>(key));
        }
    };
    show(&arrangement, ARRANGED);
    arrangement.connect_changed(Some(ARRANGED), show);
    let app = app.clone();
    Watch {
        roster: runtime::spawn(async move {
            if let Err(problem) = observe(&app).await {
                let roster = Roster {
                    problem: Some(problem),
                    ..Roster::default()
                };
                app.send(&EXTENSIONS, &roster);
            }
        }),
        _arrangement: arrangement,
    }
}

/// Keeps the list of extensions up to date, or stops to.
#[command]
pub fn watch_extensions(app: App, extensions: State<Extensions>, on: bool) {
    extensions.0.replace(None);
    if on {
        extensions.0.replace(Some(watch(&app)));
    }
}

/// What an extension shows on its page.
#[command]
pub async fn extension_page(id: String) -> Result<Vec<PageSection>, String> {
    lasting(async move { extensions::page(&id).await }).await
}

/// Changes what's where on the taskbar.
#[command]
pub fn arrange_taskbar(arrangement: Arrangement) -> Result<(), String> {
    preview::refuse()?;
    gio::Settings::new(SETTINGS)
        .set(ARRANGED, arrangement)
        .map_err(|error| error.to_string())
}

#[derive(Deserialize, Type, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum ExtensionChange {
    Enable,
    Disable,
    Reload,
    Remove,
}

/// Turns an extension on or off, starts it again or removes it.
#[command]
pub async fn change_extension(id: String, change: ExtensionChange) -> Result<(), String> {
    preview::refuse()?;
    let method = match change {
        ExtensionChange::Enable => "Enable",
        ExtensionChange::Disable => "Disable",
        ExtensionChange::Reload => "Reload",
        ExtensionChange::Remove => "Remove",
    };
    lasting(async move { extensions::request(method, &id).await }).await
}

/// Changes one of an extension's settings.
#[command]
pub async fn set_extension(
    id: String,
    key: String,
    value: ExtensionSettingValue,
) -> Result<(), String> {
    preview::refuse()?;
    lasting(async move { extensions::set(&id, &key, value).await }).await
}

/// Tells an extension that someone used something on its page.
#[command]
pub async fn act_on_extension(
    id: String,
    action: String,
    value: ExtensionSettingValue,
) -> Result<(), String> {
    preview::refuse()?;
    lasting(async move { extensions::act(&id, &action, value).await }).await
}

/// Has the extension in this folder run inside Luft, from a copy only the system can change.
#[command]
pub async fn copy_extension(id: String, path: String) -> Result<(), String> {
    preview::refuse()?;
    lasting(async move { unreviewed::install_copy(&id, &path).await }).await
}

/// Has the extension in this folder run inside Luft, as the folder changes.
#[command]
pub async fn run_extension_from_folder(id: String, path: String) -> Result<(), String> {
    preview::refuse()?;
    lasting(async move { unreviewed::run_from_folder(&id, &path).await }).await
}

/// Has an extension no store reviewed run inside Luft no longer.
#[command]
pub async fn stop_unreviewed(id: String) -> Result<(), String> {
    preview::refuse()?;
    lasting(async move { unreviewed::stop(&id).await }).await
}
