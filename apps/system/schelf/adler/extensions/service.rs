use crate::Sender;
use futures_util::StreamExt;
use gio::prelude::*;
use luft_app::Empty;
use luft_dbus::runtime;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::extensions::{self, ExtensionTarget, unreviewed};
use settings_lib::protection::developer;

type Arrangement = Vec<(String, Vec<String>)>;
const ARRANGEMENT: &str = "taskbar-arrangement";

struct Watch {
    task: tokio::task::JoinHandle<()>,
    settings: gio::Settings,
}

impl Drop for Watch {
    fn drop(&mut self) {
        self.task.abort();
    }
}

fn watch(out: Sender) -> Watch {
    let settings = gio::Settings::new("com.lantharos.luft");
    let changed = out.clone();
    let sync = move |settings: &gio::Settings, key: &str| {
        changed.send("schelf.arrangement", &settings.get::<Arrangement>(key));
    };
    sync(&settings, ARRANGEMENT);
    settings.connect_changed(Some(ARRANGEMENT), sync);
    let task = runtime::spawn(async move {
        if let Err(error) = observe(&out).await {
            out.send("schelf.extensions", &json!({"error":error}));
        }
    });
    Watch { task, settings }
}

pub fn start(out: Sender, preview: bool) -> impl FnMut(Value) {
    let mut active = None;
    move |value| {
        if let Some(enabled) = value.as_bool() {
            active = enabled.then(|| watch(out.clone()));
            return;
        }
        let Some(watch) = &active else { return };
        let token = value["token"].clone();
        let report = out.clone();
        let reply = move |result| report.send("schelf.extension-result", &(token, result));
        let request = match serde_json::from_value::<Request>(value) {
            Ok(request) => request,
            Err(error) => return reply(Err(error.to_string())),
        };
        if preview && !matches!(request, Request::Page(_)) {
            reply(Err(String::new()));
        } else if let Request::Arrange(arrangement) = request {
            reply(
                watch
                    .settings
                    .set(ARRANGEMENT, arrangement)
                    .map(|_| Value::Null)
                    .map_err(|e| e.to_string()),
            );
        } else {
            runtime::spawn(async move { reply(run(request).await) });
        }
    }
}

async fn observe(out: &Sender) -> Result<(), String> {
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
        out.send(
            "schelf.extensions",
            &json!({"data":list,"developer":developer,"allowed":unreviewed,"add":add}),
        );
        loop {
            tokio::select! {
                change = changes.next() => {
                    change.ok_or("Extensions disconnected")?;
                    break;
                }
                change = pages.next() => {
                    let message = change.ok_or("Extensions disconnected")?;
                    if let Ok((id,)) = message.body().deserialize::<(String,)>() {
                        out.send("schelf.extension-changed", &[id]);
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
    Arrange(Arrangement),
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

async fn run(command: Request) -> Result<Value, String> {
    use Request::*;
    match command {
        Page(target) => return Ok(json!(extensions::page(target).await?)),
        Arrange(_) => unreachable!(),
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
