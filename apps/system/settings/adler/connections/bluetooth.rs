use super::{decode, preview};
use crate::Sender;
use futures_util::stream;
use luft_dbus::objects;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::bluetooth::{
    actions, adapter, agent, bluetooth as snapshot, rfkill, signals, windows,
};
use std::pin::pin;

#[derive(Clone)]
struct Prompt(Sender);
impl agent::Prompt for Prompt {
    fn request(&self, request: agent::PairingRequest) {
        self.0.send("settings.pairing", &request);
    }
    fn cancel(&self) {
        self.0.send("settings.pairing", &Value::Null);
    }
}

pub async fn observe(out: &Sender, browse: bool) -> Result<(), String> {
    let mut changes = pin!(stream::select(signals::bluez().await?, rfkill::changes()));
    if !browse {
        while !settings_lib::bluetooth::present().await {
            out.send("settings.bluetooth", &Value::Null);
            if !objects::settle(&mut changes).await {
                return Ok(());
            }
        }
    }
    if browse && !preview() {
        if let Err(error) = agent::register(&Prompt(out.clone())).await {
            eprintln!("bluetooth: {error}");
        }
        out.send(
            "settings.windows",
            &windows::waiting().await.unwrap_or_default(),
        );
    }
    loop {
        let data = snapshot().await?;
        if browse
            && !preview()
            && let Some(adapter) = &data.adapter
        {
            actions::browse(adapter).await;
        }
        out.send("settings.bluetooth", &data);
        if !objects::settle(&mut changes).await {
            return Ok(());
        }
    }
}

pub async fn close(out: &Sender) {
    agent::unregister(&Prompt(out.clone())).await;
    if let Ok(adapter) = adapter().await {
        actions::stop_browsing(&adapter).await;
    }
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Command {
    Power(bool),
    Connect(String),
    Disconnect(String),
    Pair(String),
    Cancel(String),
    Forget(String),
    Trust { device: String, trusted: bool },
    Visible { visible: bool, timeout: u32 },
    Answer { id: u32, value: Option<String> },
    Import,
}
pub async fn run(command: Value) -> Result<Value, String> {
    use Command::*;
    match decode(command)? {
        Power(enabled) => actions::set_powered(&adapter().await?, enabled).await?,
        Connect(path) => actions::connect(&path).await?,
        Disconnect(path) => actions::disconnect(&path).await?,
        Pair(path) => actions::pair(&path).await?,
        Cancel(path) => actions::cancel_pairing(&path).await?,
        Forget(path) => actions::forget(&path).await?,
        Trust { device, trusted } => actions::set_trusted(&device, trusted).await?,
        Visible { visible, timeout } => {
            actions::set_visible(&adapter().await?, visible, timeout).await?
        }
        Answer { id, value } => agent::answer(id, value),
        Import => return Ok(json!(windows::import().await?)),
    }
    Ok(Value::Null)
}
