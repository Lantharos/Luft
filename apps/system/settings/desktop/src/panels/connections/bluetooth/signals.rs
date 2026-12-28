use super::SERVICE;
use futures_util::{Stream, StreamExt, stream};
use luft_app::dbus::{self, failed, objects};
use zbus::message::Type;
use zbus::{MatchRule, MessageStream};
const OBJECT_MANAGER: &str = "org.freedesktop.DBus.ObjectManager";

pub async fn bluez() -> Result<impl Stream<Item = ()>, String> {
    let system = dbus::system().await?;
    let devices = objects::signals(system, SERVICE, "/org/bluez").await?;
    let rule = MatchRule::builder()
        .msg_type(Type::Signal)
        .sender(SERVICE)
        .interface(OBJECT_MANAGER)
        .path("/")
        .build()
        .map_err(failed)?;
    let interfaces = MessageStream::for_match_rule(rule, system, None)
        .await
        .map_err(failed)?;
    Ok(stream::select(devices, interfaces).map(drop))
}
