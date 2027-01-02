use futures_util::{Stream, StreamExt, stream};
use luft_app::dbus::{self, failed, objects};
use serde::Serialize;
use zbus::{MatchRule, MessageStream, Proxy};

const PATH: &str = "/com/lantharos/Roof/Pens";
const PENS: &str = "com.lantharos.Roof.Pens";
const BUS: &str = "org.freedesktop.DBus";

#[derive(Serialize, Clone, PartialEq, Eq, specta::Type)]
#[serde(rename_all = "lowercase")]
pub enum PenKind {
    Screen,
    Tablet,
}

#[derive(Serialize, Clone, PartialEq, Eq, specta::Type)]
pub struct PenDevice {
    pub id: String,
    pub name: String,
    pub kind: PenKind,
}

pub async fn read() -> Result<Vec<PenDevice>, String> {
    let proxy = Proxy::new(dbus::session().await?, PENS, PATH, PENS)
        .await
        .map_err(failed)?;
    let rows: Vec<(String, String, String)> =
        proxy.get_property("Devices").await.map_err(failed)?;
    Ok(rows
        .into_iter()
        .map(|(id, name, kind)| PenDevice {
            id,
            name,
            kind: if kind == "tablet" {
                PenKind::Tablet
            } else {
                PenKind::Screen
            },
        })
        .collect())
}

pub async fn present() -> bool {
    read().await.is_ok_and(|devices| !devices.is_empty())
}

pub async fn changes() -> Result<impl Stream<Item = ()>, String> {
    let session = dbus::session().await?;
    let owner = MatchRule::builder()
        .msg_type(zbus::message::Type::Signal)
        .sender(BUS)
        .member("NameOwnerChanged")
        .arg(0, PENS)
        .build()
        .map_err(failed)?;
    let owners = MessageStream::for_match_rule(owner, session, None)
        .await
        .map_err(failed)?;
    let devices = objects::signals(session, PENS, PATH).await?;
    Ok(stream::select(owners, devices).map(drop))
}
