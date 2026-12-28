#[path = "../accounts/mod.rs"]
mod accounts;
mod bluetooth;
mod network;
mod printers;
#[path = "../keyboard/speech.rs"]
mod speech;

use super::system::preview;
use crate::Sender;
use luft_dbus::runtime;
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::watch;

#[derive(Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Page {
    Keyboard,
    Accounts,
    Network,
    Bluetooth,
    Printers,
}

impl Page {
    fn topic(self) -> &'static str {
        match self {
            Self::Keyboard => "settings.dictation",
            Self::Accounts => "settings.accounts",
            Self::Network => "settings.network",
            Self::Bluetooth => "settings.bluetooth",
            Self::Printers => "settings.printers",
        }
    }

    async fn observe(self, out: &Sender) -> Result<(), String> {
        match self {
            Self::Keyboard => speech::observe(out).await,
            Self::Accounts => accounts::observe(out).await,
            Self::Network => network::observe(out).await,
            Self::Bluetooth => bluetooth::observe(out).await,
            Self::Printers => printers::observe(out).await,
        }
    }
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
                    result = current.observe(&events) => {
                        if let Err(error) = result {
                            eprintln!("{}: {error}", current.topic());
                            events.send(current.topic(), &Value::Null);
                        }
                        changes.changed().await
                    }
                    changed = changes.changed() => changed
                };
                if current == Page::Accounts && !preview() {
                    accounts::stop().await;
                }
                if current == Page::Bluetooth && !preview() {
                    bluetooth::close(&events).await;
                }
                if current == Page::Network {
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
            let result = if preview() {
                Err(String::new())
            } else {
                match page {
                    Page::Keyboard => speech::run(request.command).await,
                    Page::Accounts => accounts::run(request.command, &out).await,
                    Page::Network => network::run(request.command).await,
                    Page::Bluetooth => bluetooth::run(request.command).await,
                    Page::Printers => printers::run(request.command).await,
                }
            };
            out.send(
                "settings.device.result",
                &json!({"id": request.id,"result":result}),
            );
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
