use std::future::ready;

use futures_util::StreamExt;
use luft_app::dbus::{self, objects};
use zbus::fdo::PropertiesChanged;
use zbus::message::Message;

use super::bus::{ACCESS, PATH, PROPERTIES, SERVICE, SSH, STATUS};
use super::snapshot::{self, Keyring};

fn concerns_keyring(message: &Message) -> bool {
    let header = message.header();
    let interface = header.interface().map(|name| name.as_str());
    let member = header.member().map(|name| name.as_str());
    match (interface, member) {
        (Some(ACCESS | SSH), Some("Changed")) => true,
        (Some(PROPERTIES), Some("PropertiesChanged")) => {
            PropertiesChanged::from_message(message.clone()).is_some_and(|signal| {
                signal
                    .args()
                    .is_ok_and(|args| matches!(args.interface_name.as_str(), STATUS | SSH))
            })
        }
        _ => false,
    }
}

/// Says what the keyring holds, unless there is none, and again each time that changes.
pub async fn observe(publish: impl Fn(Option<Keyring>)) -> Result<(), String> {
    let signals = objects::signals(dbus::session().await?, SERVICE, PATH).await?;
    let mut changes = signals.filter(|message| ready(message.as_ref().is_ok_and(concerns_keyring)));
    publish(snapshot::read().await?);
    while objects::settle(&mut changes).await {
        if let Ok(keyring) = snapshot::read().await {
            publish(keyring);
        }
    }
    Ok(())
}
