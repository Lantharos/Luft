use std::cell::RefCell;
use std::collections::HashMap;

use gio::glib::{self, Variant, VariantTy};
use gio::prelude::*;

const ROOF: &str = "com.lantharos.Roof";
const PATH: &str = "/com/lantharos/Roof/Sharing";
const INTERFACE: &str = "com.lantharos.Roof.Sharing";

#[derive(Clone, Copy, PartialEq, Eq)]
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

/// The choices that let apps share again without asking. Roof keeps the ones
/// that last until the person takes them back, so Settings can show them. The
/// ones that last until the app quits are only kept here: the desktop portal
/// forgets what names them when the app leaves the bus.
pub struct Grants {
    connection: gio::DBusConnection,
    until_quit: RefCell<HashMap<String, (String, Kind)>>,
}

impl Grants {
    pub fn new(connection: gio::DBusConnection) -> Self {
        Self {
            connection,
            until_quit: RefCell::default(),
        }
    }

    pub fn remember_until_quit(&self, app_id: &str, kind: Kind) -> String {
        let grant = glib::uuid_string_random().to_string();
        self.until_quit
            .borrow_mut()
            .insert(grant.clone(), (app_id.to_owned(), kind));
        grant
    }

    pub async fn remember_until_revoked(&self, app_id: &str, kind: Kind) -> anyhow::Result<String> {
        let arguments = (app_id, kind.name()).to_variant();
        let reply = call(&self.connection, "Remember", arguments, "(s)").await?;
        Ok(reply.try_get::<(String,)>()?.0)
    }

    pub fn remembers_until_quit(&self, grant: &str, app_id: &str, kind: Kind) -> bool {
        self.until_quit
            .borrow()
            .get(grant)
            .is_some_and(|(app, granted)| app == app_id && *granted == kind)
    }

    pub async fn remembers_until_revoked(&self, grant: &str, app_id: &str, kind: Kind) -> bool {
        let arguments = (grant, app_id, kind.name()).to_variant();
        call(&self.connection, "Remembers", arguments, "(b)")
            .await
            .is_ok_and(|reply| reply.get::<(bool,)>().is_some_and(|(kept,)| kept))
    }

    pub async fn forget(&self, grant: &str) {
        if self.forget_until_quit(grant) {
            return;
        }
        if let Err(error) = call(&self.connection, "Forget", (grant,).to_variant(), "()").await {
            eprintln!("luft-portal: a remembered choice wasn't forgotten: {error}");
        }
    }

    pub fn forget_until_quit(&self, grant: &str) -> bool {
        self.until_quit.borrow_mut().remove(grant).is_some()
    }

    /// Shows that an app shares now, and which of the choices Roof keeps allows it.
    pub async fn begin(&self, app_id: &str, kind: Kind, grant: Option<&str>) -> Option<Live> {
        let kept = grant
            .filter(|&grant| !self.until_quit.borrow().contains_key(grant))
            .unwrap_or_default();
        let arguments = (app_id, kind.name(), kept).to_variant();
        match call(&self.connection, "Begin", arguments, "(s)").await {
            Ok(reply) => reply.get::<(String,)>().map(|(id,)| Live {
                connection: self.connection.clone(),
                id,
                grant: grant.map(str::to_owned),
            }),
            Err(error) => {
                eprintln!("luft-portal: sharing by {app_id} isn't shown: {error}");
                None
            }
        }
    }
}

/// Shows that an app shares now, until the use is dropped.
pub struct Live {
    connection: gio::DBusConnection,
    pub id: String,
    pub grant: Option<String>,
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
