use crate::Sender;
use gio::{Cancellable, prelude::*};
use serde_json::{Value, json};
use url::Url;

pub fn nearby(out: Sender) {
    rover_lib::servers::browse(move |result| out.send("rover.nearby", &result.unwrap_or_default()));
}

fn server(address: &str) -> Option<Url> {
    let url = Url::parse(address).ok()?;
    (matches!(
        url.scheme(),
        "sftp" | "smb" | "ftp" | "dav" | "davs" | "nfs" | "afp" | "ftps"
    ) && url.has_host()
        && url.password().is_none()
        && url.query().is_none()
        && url.fragment().is_none())
    .then_some(url)
}

pub fn connect(address: &str, out: Sender, keep: bool, active: &mut Cancellable) {
    let Some(url) = server(address) else {
        out.send("rover.locationError", &[""]);
        return;
    };
    active.cancel();
    *active = Cancellable::new();
    let cancelled = active.clone();
    let prompts = out.clone();
    rover_lib::servers::mount(
        url.to_string(),
        Some(active),
        move |ask| prompts.send("rover.prompt", &ask),
        move |result| match result {
            _ if cancelled.is_cancelled() => {}
            Ok(file) => {
                out.send("rover.connected", &(url.as_str(), keep));
                super::navigate(&out, &file);
            }
            Err(error) => out.send("rover.locationError", &[error]),
        },
    );
}

pub fn list(out: &Sender, data: &Value) {
    out.send(
        "rover.servers",
        &(&data["recentServers"], &data["networkPlaces"]),
    );
}

pub fn remember(topic: &str, payload: &str, data: &mut Value) -> Result<(), serde_json::Error> {
    let (address, keep): (String, bool) = serde_json::from_str(payload)?;
    let Some(url) = server(&address) else {
        return Ok(());
    };
    let mut recents = data["recentServers"]
        .take()
        .as_array()
        .cloned()
        .unwrap_or_default();
    let mut saved = data["networkPlaces"]
        .take()
        .as_array()
        .cloned()
        .unwrap_or_default();
    if topic == "rover.remember" || !keep {
        recents.retain(|s| s != url.as_str())
    }
    if keep {
        saved.retain(|s| s["uri"] != url.as_str())
    }
    if topic == "rover.remember" {
        recents.insert(0, json!(url.as_str()));
        recents.truncate(8);
        if keep {
            saved.push(json!({"uri":url.as_str(),"name":url.host_str()}))
        }
    }
    data["recentServers"] = Value::Array(recents);
    data["networkPlaces"] = Value::Array(saved);
    Ok(())
}
