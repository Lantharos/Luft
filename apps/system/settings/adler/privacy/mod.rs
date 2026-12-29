mod keyring;
mod remote;

use super::decode;
use crate::Sender;
use futures_util::StreamExt;
use luft_app::Empty;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::protection::{crash_reports, developer, privacy, sharing};
use settings_lib::security::usb;

pub use keyring::{observe as watch_keyring, run as keyring};
pub use remote::{observe as watch_remote, run as remote};

async fn status(out: &Sender) {
    let (reports, tools) = tokio::join!(crash_reports::state(Empty {}), developer::read(Empty {}));
    out.send(
        "settings.privacy",
        &json!({
            "reports":reports.ok(),"managed":luft_policy::Policy::load().crash_reports.send,
            "developer":tools.ok().flatten()
        }),
    );
}

pub async fn observe(out: &Sender) -> Result<(), String> {
    let devices = async {
        out.send(
            "settings.usb.managed",
            &luft_policy::Policy::load().usb.protection.is_some(),
        );
        let changes = usb::USB_PROTECTION.changes().await;
        out.send("settings.usb", &usb::read().await.ok().flatten());
        if let Ok(mut changes) = changes {
            while changes.next().await.is_some() {
                if let Ok(state) = usb::read().await {
                    out.send("settings.usb", &state);
                }
            }
        }
    };
    let _ = tokio::join!(
        status(out),
        devices,
        keyring::observe(out),
        remote::follow(out)
    );
    Ok(())
}

pub async fn watch_sharing(out: &Sender) -> Result<(), String> {
    let initial = async {
        out.send("settings.tandem", &sharing::enabled(Empty {}).await.ok());
        out.send("settings.sharing", &sharing::read().await.ok());
    };
    tokio::join!(
        sharing::observe_tandem(|on| out.send("settings.tandem", &on)),
        sharing::observe(|items| out.send("settings.sharing", &items)),
        initial
    );
    Ok(())
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Privacy {
    UsbMode(usb::UsbMode),
    AllowUsb(String),
    ForgetUsb(String),
    ClearHistory,
    Reports(crash_reports::CrashReportsChoice),
    ResetReports,
    Developer(developer::DeveloperTools),
}

pub async fn run(cmd: Value, out: &Sender) -> Result<Value, String> {
    match decode(cmd)? {
        Privacy::UsbMode(mode) if luft_policy::Policy::load().usb.protection.is_none() => {
            return usb::set_mode(mode).await.map(|_| Value::Null);
        }
        Privacy::UsbMode(_) => return Err(String::new()),
        Privacy::AllowUsb(id) => return usb::allow(id).await.map(|_| Value::Null),
        Privacy::ForgetUsb(id) => return usb::forget(id).await.map(|_| Value::Null),
        Privacy::ClearHistory => privacy::clear_history(Empty {})?,
        Privacy::Reports(choice) if luft_policy::Policy::load().crash_reports.send.is_none() => {
            crash_reports::choose(choice).await?
        }
        Privacy::Reports(_) => return Err(String::new()),
        Privacy::ResetReports => crash_reports::reset(Empty {}).await?,
        Privacy::Developer(tools) => developer::set(tools).await?,
    }
    status(out).await;
    Ok(Value::Null)
}

pub async fn share(cmd: Value) -> Result<Value, String> {
    #[derive(Deserialize)]
    #[serde(tag = "op", content = "data", rename_all = "camelCase")]
    enum Command {
        Tandem(sharing::TandemSwitch),
        Revoke(sharing::SharedTarget),
    }
    match decode(cmd)? {
        Command::Tandem(data) => sharing::set_enabled(data).await?,
        Command::Revoke(data) => sharing::revoke(data).await?,
    }
    Ok(Value::Null)
}
