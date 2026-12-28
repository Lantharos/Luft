use crate::Sender;
use futures_util::StreamExt;
use luft_app::Empty;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::extensions::{self, ExtensionTarget, unreviewed};
use settings_lib::protection::developer;

use super::decode;

pub async fn observe(out: &Sender) -> Result<(), String> {
    let proxy = extensions::proxy().await?;
    let mut changes = proxy
        .receive_signal("ExtensionsChanged")
        .await
        .map_err(luft_dbus::failed)?;
    let mut pages = proxy
        .receive_signal("PageChanged")
        .await
        .map_err(luft_dbus::failed)?;
    let developer = developer::read(Empty {})
        .await
        .ok()
        .flatten()
        .unwrap_or(false);
    let add = extensions::can_add();
    loop {
        let list = extensions::list().await?;
        let unreviewed = luft_policy::Policy::load().extensions.unreviewed;
        out.send("settings.extensions", &(list, developer, unreviewed, add));
        loop {
            tokio::select! {
                change = changes.next() => {
                    change.ok_or("Extensions disconnected")?;
                    break;
                }
                change = pages.next() => {
                    let message = change.ok_or("Extensions disconnected")?;
                    if let Ok((id,)) = message.body().deserialize::<(String,)>() {
                        out.send("settings.extension.changed", &[id]);
                    }
                }
            }
        }
    }
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Request {
    Page(ExtensionTarget),
    Enable(ExtensionTarget),
    Disable(ExtensionTarget),
    Reload(ExtensionTarget),
    Remove(ExtensionTarget),
    Set(extensions::ExtensionSettingChange),
    Act(extensions::ExtensionAct),
    Copy(unreviewed::UnreviewedExtension),
    Folder(unreviewed::UnreviewedExtension),
    Stop(ExtensionTarget),
}

pub async fn run(command: Value) -> Result<Value, String> {
    use Request::*;
    match decode(command)? {
        Page(target) => return Ok(json!(extensions::page(target).await?)),
        _ if super::preview() => return Err(String::new()),
        Enable(target) => extensions::request("Enable", target).await?,
        Disable(target) => extensions::request("Disable", target).await?,
        Reload(target) => extensions::request("Reload", target).await?,
        Remove(target) => extensions::request("Remove", target).await?,
        Set(change) => extensions::set(change).await?,
        Act(action) => extensions::act(action).await?,
        Copy(source) => unreviewed::install_copy(source).await?,
        Folder(source) => unreviewed::run_from_folder(source).await?,
        Stop(target) => unreviewed::stop(target).await?,
    }
    Ok(Value::Null)
}
