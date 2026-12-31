#[path = "../accounts/mod.rs"]
mod accounts;
mod bluetooth;
#[path = "../audio/effects.rs"]
mod effects;
#[path = "../services/folders.rs"]
mod folders;
#[path = "../services/grants.rs"]
mod grants;
mod hardware;
#[path = "../appearance/library.rs"]
mod library;
mod network;
mod printers;
#[path = "../privacy/mod.rs"]
mod privacy;
#[path = "../keyboard/speech.rs"]
mod speech;

use super::system::preview;
use crate::Sender;
use folders::Followed;
use luft_dbus::runtime;
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::watch;

#[derive(Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Page {
    #[serde(alias = "sounds", alias = "custom", alias = "notificationSounds")]
    Effects,
    Home,
    #[serde(alias = "appearance", alias = "desktop")]
    Taskbar,
    Themes,
    Wallpaper,
    Text,
    #[serde(alias = "cursorStore")]
    Pointer,
    Login,
    Privacy,
    Sharing,
    Keyring,
    Remote,
    #[serde(alias = "pen")]
    Lock,
    Power,
    Display,
    Language,
    Keyboard,
    Shortcuts,
    Dictation,
    #[serde(alias = "signIn")]
    Accounts,
    #[serde(alias = "permissions")]
    Apps,
    Network,
    Bluetooth,
    Printers,
}

impl Page {
    fn topic(self) -> &'static str {
        match self {
            Self::Effects => "settings.effects",
            Self::Home => "settings.home",
            Self::Themes => "settings.themes",
            Self::Wallpaper => "wallpapers",
            Self::Text => "settings.fonts",
            Self::Pointer => "settings.cursors",
            Self::Privacy => "settings.privacy",
            Self::Sharing => "settings.sharing",
            Self::Remote => "settings.remote",
            Self::Keyring => "settings.keyring",
            Self::Login => "settings.login",
            Self::Power | Self::Lock => "settings.power",
            Self::Display => "settings.brightness",
            Self::Language => "settings.clock",
            Self::Keyboard => "settings.layouts",
            Self::Shortcuts | Self::Taskbar => "settings.extensions",
            Self::Dictation => "settings.dictation",
            Self::Accounts => "settings.accounts",
            Self::Apps => "settings.grants",
            Self::Network => "settings.network",
            Self::Bluetooth => "settings.bluetooth",
            Self::Printers => "settings.printers",
        }
    }

    async fn report(self, out: &Sender, source: impl Future<Output = Result<(), String>>) {
        if let Err(error) = source.await {
            eprintln!("{}: {error}", self.topic());
            out.send(self.topic(), &Value::Null);
        }
    }

    async fn observe(self, out: &Sender) -> Result<(), String> {
        match self {
            Self::Effects => Ok(()),
            Self::Themes => load_themes(out).await,
            Self::Wallpaper => Ok(()),
            Self::Text => {
                let folders = Followed::new(luft_app::fonts::user_folders(), 4);
                loop {
                    library::fonts(out).await?;
                    folders.changed().await;
                }
            }
            Self::Pointer => {
                let folders = Followed::new(settings_lib::cursors::search_path(), 1);
                loop {
                    library::cursors(out).await?;
                    folders.changed().await;
                }
            }
            Self::Home => {
                tokio::join!(
                    Self::Network.report(out, network::observe(out, false)),
                    Self::Bluetooth.report(out, bluetooth::observe(out, false)),
                    Self::Power.report(out, hardware::observe_power(out, false)),
                );
                Ok(())
            }
            Self::Privacy => privacy::observe(out).await,
            Self::Sharing => privacy::watch_sharing(out).await,
            Self::Remote => privacy::watch_remote(out).await,
            Self::Keyring => privacy::watch_keyring(out).await,
            Self::Login => accounts::login::observe(out).await,
            Self::Lock => hardware::observe_power(out, false).await,
            Self::Power => hardware::observe_power(out, true).await,
            Self::Display => {
                settings_lib::brightness::observe(|current| {
                    out.send("settings.brightness", &current)
                })
                .await
            }
            Self::Language => hardware::observe_clock(out).await,
            Self::Keyboard => {
                let folders = settings_lib::layouts::user_folder()
                    .into_iter()
                    .chain([settings_lib::methods::COMPONENTS.into()])
                    .collect();
                let folders = Followed::new(folders, 0);
                loop {
                    speech::sources(out).await;
                    folders.changed().await;
                }
            }
            Self::Shortcuts | Self::Taskbar => speech::extensions(out).await,
            Self::Dictation => speech::observe(out).await,
            Self::Accounts => accounts::observe(out).await,
            Self::Apps => {
                settings_lib::app_permissions::observe(|apps| out.send("settings.grants", &apps))
                    .await
            }
            Self::Network => network::observe(out, true).await,
            Self::Bluetooth => bluetooth::observe(out, true).await,
            Self::Printers => printers::observe(out).await,
        }
    }
}

async fn load_themes(out: &Sender) -> Result<(), String> {
    out.send("settings.themes", &settings_lib::themes::overview().await?);
    Ok(())
}

pub struct Devices {
    page: watch::Sender<Option<Page>>,
    out: Sender,
}

impl Devices {
    pub fn new(out: Sender) -> Self {
        let (page, mut changes) = watch::channel::<Option<Page>>(None);
        let events = out.clone();
        runtime::spawn(async move {
            loop {
                let Some(current) = *changes.borrow_and_update() else {
                    if changes.changed().await.is_err() {
                        break;
                    }
                    continue;
                };
                let changed = tokio::select! {
                    () = current.report(&events, current.observe(&events)) => changes.changed().await,
                    changed = changes.changed() => changed
                };
                if current == Page::Accounts && !preview() {
                    accounts::stop().await;
                }
                if current == Page::Bluetooth && !preview() {
                    bluetooth::close(&events).await;
                }
                if matches!(current, Page::Network | Page::Home) {
                    luft_network::close();
                }
                if changed.is_err() {
                    break;
                }
            }
        });
        Self { page, out }
    }

    pub fn watch(&mut self, json: &str) {
        let next = serde_json::from_str(json).ok();
        self.page
            .send_if_modified(|page| std::mem::replace(page, next) != next);
    }

    pub fn request(&self, json: &str) {
        let Some(page) = *self.page.borrow() else {
            return;
        };
        let out = self.out.clone();
        let Ok(request) = serde_json::from_str::<Request>(json) else {
            return;
        };
        runtime::spawn(async move {
            let sensitive = page == Page::Network
                && matches!(
                    request.command["op"].as_str(),
                    Some("profileSecret" | "keys")
                );
            let result = if matches!(page, Page::Home | Page::Network)
                && request.command["op"] == "traffic"
            {
                let Some(device) = request.command["data"].as_str() else {
                    return;
                };
                settings_lib::traffic::sample(device)
                    .await
                    .map(|sample| json!(sample))
            } else if preview()
                && !(page == Page::Wallpaper
                    && matches!(request.command["op"].as_str(), Some("preview" | "position")))
            {
                Err(String::new())
            } else {
                match page {
                    Page::Effects => effects::run(request.command).await,
                    Page::Wallpaper => super::wallpaper::run(request.command).await,
                    Page::Text => library::font_command(request.command, &out).await,
                    Page::Pointer => library::cursor_command(request.command, &out).await,
                    Page::Themes => {
                        let export = request.command["op"] == "export";
                        let result = settings_lib::themes::run(request.command).await;
                        if !export && result.is_ok() {
                            Page::Themes.report(&out, load_themes(&out)).await;
                        }
                        result
                    }
                    Page::Home => match request.command["op"].as_str() {
                        Some("wifi") => network::run(request.command).await,
                        Some("power") => bluetooth::run(request.command).await,
                        _ => return,
                    },
                    Page::Privacy => privacy::run(request.command, &out).await,
                    Page::Sharing => privacy::share(request.command).await,
                    Page::Remote => privacy::remote(request.command, &out).await,
                    Page::Keyring => privacy::keyring(request.command).await,
                    Page::Login => accounts::login::run(request.command).await,
                    Page::Lock => {
                        let Ok(choice) = serde_json::from_value(request.command["data"].clone())
                        else {
                            return;
                        };
                        settings_lib::lock_picture::select(choice)
                            .await
                            .map(|picture| json!(picture))
                    }
                    Page::Power => hardware::energy(request.command).await,
                    Page::Display => hardware::display(request.command).await,
                    Page::Language => hardware::clock(request.command).await,
                    Page::Keyboard | Page::Shortcuts | Page::Dictation => {
                        speech::run(request.command).await
                    }
                    Page::Taskbar => return,
                    Page::Accounts => accounts::run(request.command, &out).await,
                    Page::Apps => grants::run(request.command).await,
                    Page::Network => network::run(request.command).await,
                    Page::Bluetooth => bluetooth::run(request.command).await,
                    Page::Printers => printers::run(request.command).await,
                }
            };
            out.send(
                "settings.device.result",
                &json!({"id": request.id,"result":result}),
            );
            if sensitive {
                out.send("settings.device.result", &Value::Null);
            }
        });
    }
}

#[derive(Deserialize)]
struct Request {
    id: u32,
    command: Value,
}

fn decode<T: serde::de::DeserializeOwned>(command: Value) -> Result<T, String> {
    serde_json::from_value(command).map_err(|e| e.to_string())
}
