use gio::glib::{Variant, VariantTy};
use gio::prelude::*;

const ROOF: &str = "com.lantharos.Roof";
const PATH: &str = "/com/lantharos/Roof/Sharing";
const INTERFACE: &str = "com.lantharos.Roof.Sharing";

#[derive(Clone, Copy)]
pub enum Kind {
    Screen,
    Control,
}

impl Kind {
    fn name(self) -> &'static str {
        match self {
            Self::Screen => "screen",
            Self::Control => "control",
        }
    }
}

async fn call(
    connection: &gio::DBusConnection,
    method: &str,
    arguments: Variant,
    reply: &str,
) -> anyhow::Result<Variant> {
    Ok(connection
        .call_future(
            Some(ROOF),
            PATH,
            INTERFACE,
            method,
            Some(&arguments),
            Some(VariantTy::new(reply)?),
            gio::DBusCallFlags::NONE,
            -1,
        )
        .await?)
}

/// Keeps that an app may share again without asking, so Settings can show
/// and take back the choice, and gives back what names it.
pub async fn remember(
    connection: &gio::DBusConnection,
    app_id: &str,
    kind: Kind,
) -> anyhow::Result<String> {
    let reply = call(
        connection,
        "Remember",
        (app_id, kind.name()).to_variant(),
        "(s)",
    )
    .await?;
    Ok(reply
        .get::<(String,)>()
        .map(|(grant,)| grant)
        .unwrap_or_default())
}

pub async fn remembers(
    connection: &gio::DBusConnection,
    grant: &str,
    app_id: &str,
    kind: Kind,
) -> bool {
    call(
        connection,
        "Remembers",
        (grant, app_id, kind.name()).to_variant(),
        "(b)",
    )
    .await
    .is_ok_and(|reply| reply.get::<(bool,)>().is_some_and(|(kept,)| kept))
}

pub async fn forget(connection: &gio::DBusConnection, grant: &str) {
    if let Err(error) = call(connection, "Forget", (grant,).to_variant(), "()").await {
        eprintln!("luft-portal: a remembered choice wasn't forgotten: {error}");
    }
}

/// Shows that an app shares now, until the use is dropped.
pub struct Live {
    connection: gio::DBusConnection,
    pub id: String,
}

impl Live {
    pub async fn begin(
        connection: &gio::DBusConnection,
        app_id: &str,
        kind: Kind,
        grant: Option<&str>,
    ) -> Option<Self> {
        let arguments = (app_id, kind.name(), grant.unwrap_or_default()).to_variant();
        match call(connection, "Begin", arguments, "(s)").await {
            Ok(reply) => reply.get::<(String,)>().map(|(id,)| Self {
                connection: connection.clone(),
                id,
            }),
            Err(error) => {
                eprintln!("luft-portal: sharing by {app_id} isn't shown: {error}");
                None
            }
        }
    }
}

impl Drop for Live {
    fn drop(&mut self) {
        self.connection.call(
            Some(ROOF),
            PATH,
            INTERFACE,
            "End",
            Some(&(self.id.as_str(),).to_variant()),
            None,
            gio::DBusCallFlags::NO_AUTO_START,
            -1,
            gio::Cancellable::NONE,
            |_| {},
        );
    }
}

/// Calls `revoked` with what the person took back in Settings, for as long
/// as the subscription lives.
pub fn follow_revoked(
    connection: &gio::DBusConnection,
    revoked: impl Fn(&str) + 'static,
) -> gio::SignalSubscription {
    connection.subscribe_to_signal(
        Some(ROOF),
        Some(INTERFACE),
        Some("Revoked"),
        Some(PATH),
        None,
        gio::DBusSignalFlags::NONE,
        move |signal| {
            if let Some((id,)) = signal.parameters.get::<(String,)>() {
                revoked(&id);
            }
        },
    )
}
