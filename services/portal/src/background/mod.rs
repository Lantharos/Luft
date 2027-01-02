mod sign_in;

use std::collections::{HashMap, HashSet};

use gio::glib::{self, Variant, VariantTy};
use gio::prelude::*;

use crate::portal::{self, Results, SUCCESS, respond, unknown};

pub use sign_in::follow as follow_sign_in;

const INTERFACE: &str = "org.freedesktop.impl.portal.Background";
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Background">
  <method name="GetAppState"><arg type="a{sv}" name="apps" direction="out"/></method>
  <method name="NotifyBackground">
    <arg type="o" name="handle" direction="in"/><arg type="s" name="app_id" direction="in"/><arg type="s" name="name" direction="in"/>
    <arg type="u" name="response" direction="out"/><arg type="a{sv}" name="results" direction="out"/>
  </method>
  <signal name="RunningApplicationsChanged"/>
</interface></node>"#;

const KESTREL: &str = "com.lantharos.Kestrel";
const WINDOWS_PATH: &str = "/com/lantharos/Kestrel/OpenWindows";
const WINDOWS: &str = "com.lantharos.Kestrel.OpenWindows";
const STORE: &str = "org.freedesktop.impl.portal.PermissionStore";
const STORE_PATH: &str = "/org/freedesktop/impl/portal/PermissionStore";

const RUNNING: u32 = 1;
const LEAVE_IT: u32 = 2;

type Windows = HashMap<String, Vec<(u32, String, bool)>>;
type Permissions = (HashMap<String, Vec<String>>, Variant);

pub fn register(connection: &gio::DBusConnection) -> anyhow::Result<gio::RegistrationId> {
    let bus = connection.clone();
    portal::register(
        connection,
        XML,
        INTERFACE,
        move |method, _, invocation| match method {
            "GetAppState" => {
                let bus = bus.clone();
                glib::spawn_future_local(async move {
                    match states(&bus).await {
                        Ok(apps) => invocation.return_value(Some(&(apps,).to_variant())),
                        Err(error) => invocation.return_dbus_error(
                            "org.freedesktop.DBus.Error.Failed",
                            &format!("Kestrel didn't say which apps have windows: {error}"),
                        ),
                    }
                });
            }
            "NotifyBackground" => respond(
                invocation,
                SUCCESS,
                Results::from([("result".into(), LEAVE_IT.to_variant())]),
            ),
            _ => unknown(invocation, method),
        },
        &[],
    )
}

/// The portal ends a windowless app whose background permission was taken away. That permission
/// is about starting at sign-in here, so those apps count as running too.
async fn states(bus: &gio::DBusConnection) -> anyhow::Result<HashMap<String, Variant>> {
    let mut apps = with_windows(bus).await?;
    apps.extend(refused(bus).await);
    Ok(apps
        .into_iter()
        .map(|app| (app, RUNNING.to_variant()))
        .collect())
}

async fn with_windows(bus: &gio::DBusConnection) -> anyhow::Result<HashSet<String>> {
    let reply = bus
        .call_future(
            Some(KESTREL),
            WINDOWS_PATH,
            WINDOWS,
            "List",
            None,
            Some(VariantTy::new("(a{sa(usb)})")?),
            gio::DBusCallFlags::NO_AUTO_START,
            -1,
        )
        .await?;
    let (windows,): (Windows,) = reply.try_get()?;
    Ok(windows
        .into_keys()
        .map(|entry| entry.trim_end_matches(".desktop").to_owned())
        .collect())
}

/// The store answers with an error until an app has asked for the first time.
async fn refused(bus: &gio::DBusConnection) -> Vec<String> {
    let reply = bus
        .call_future(
            Some(STORE),
            STORE_PATH,
            STORE,
            "Lookup",
            Some(&("background", "background").to_variant()),
            None,
            gio::DBusCallFlags::NONE,
            -1,
        )
        .await;
    let Some((permissions, _)) = reply.ok().and_then(|reply| reply.get::<Permissions>()) else {
        return Vec::new();
    };
    permissions
        .into_iter()
        .filter(|(_, permission)| permission.iter().any(|answer| answer == "no"))
        .map(|(app, _)| app)
        .collect()
}
