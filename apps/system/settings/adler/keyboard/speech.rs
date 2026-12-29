use super::decode;
use crate::Sender;
use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::Value;
use settings_lib::{
    dictation::{self, client},
    extensions,
};
use std::pin::pin;

async fn speech(out: &Sender) -> Result<(), String> {
    let mut changes = pin!(client::changes().await?);
    loop {
        out.send("settings.dictation", &client::overview().await?);
        if changes.next().await.is_none() {
            return Ok(());
        }
    }
}
async fn extensions(out: &Sender) -> Result<(), String> {
    let proxy = extensions::proxy().await?;
    let mut changes = proxy
        .receive_signal("ExtensionsChanged")
        .await
        .map_err(luft_dbus::failed)?;
    loop {
        out.send("settings.shortcut.extensions", &extensions::list().await?);
        if changes.next().await.is_none() {
            return Ok(());
        }
    }
}
pub async fn observe(out: &Sender) -> Result<(), String> {
    let watch = async {
        if speech(out).await.is_err() {
            out.send("settings.dictation", &Value::Null);
        }
    };
    let sources = async {
        let (layouts, methods) = tokio::join!(
            tokio::task::spawn_blocking(settings_lib::layouts::all),
            settings_lib::methods::all()
        );
        if let Ok(layouts) = layouts {
            out.send("settings.layouts", &(layouts, methods.unwrap_or_default()));
        }
    };
    tokio::join!(sources, watch, async {
        if extensions(out).await.is_err() {
            out.send("settings.shortcut.extensions", &Value::Null);
        }
    });
    Ok(())
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Command {
    Install(String),
    Cancel(String),
    Remove(String),
    Homepage(dictation::Homepage),
    Extension(extensions::ExtensionShortcutChange),
}
pub async fn run(command: Value) -> Result<Value, String> {
    use Command::*;
    match decode(command)? {
        Install(id) => client::install(&id).await?,
        Cancel(id) => client::cancel_install(&id).await?,
        Remove(id) => client::remove(&id).await?,
        Homepage(address) => dictation::open_homepage(address)?,
        Extension(data) => extensions::set_shortcut(data).await?,
    }
    Ok(Value::Null)
}
