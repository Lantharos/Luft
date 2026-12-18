mod objects;

use std::collections::HashMap;

use gio::glib::Variant;
use gio::prelude::*;

pub use objects::Exported;

pub const DESKTOP: &str = "org.freedesktop.portal.Desktop";
pub const PATH: &str = "/org/freedesktop/portal/desktop";

pub const SUCCESS: u32 = 0;
pub const CANCELLED: u32 = 1;
pub const ENDED: u32 = 2;

pub type Results = HashMap<String, Variant>;

pub fn respond(invocation: gio::DBusMethodInvocation, code: u32, results: Results) {
    invocation.return_value(Some(&(code, results).to_variant()));
}

pub fn option<T: gio::glib::variant::FromVariant>(options: &Results, key: &str) -> Option<T> {
    options.get(key)?.get()
}

pub fn unknown(invocation: gio::DBusMethodInvocation, method: &str) {
    invocation.return_dbus_error(
        "org.freedesktop.DBus.Error.UnknownMethod",
        &format!("{method} isn't offered here"),
    );
}

pub fn register(
    connection: &gio::DBusConnection,
    xml: &str,
    name: &str,
    call: impl Fn(&str, Variant, gio::DBusMethodInvocation) + 'static,
    properties: &'static [(&'static str, u32)],
) -> anyhow::Result<gio::RegistrationId> {
    let node = gio::DBusNodeInfo::for_xml(xml)?;
    let interface = node
        .lookup_interface(name)
        .ok_or_else(|| anyhow::anyhow!("the {name} interface is missing"))?;
    let bus = connection.clone();
    let call = std::rc::Rc::new(call);
    Ok(connection
        .register_object(PATH, &interface)
        .method_call(move |_, _, _, _, method, parameters, invocation| {
            let bus = bus.clone();
            let call = call.clone();
            let method = method.to_owned();
            gio::glib::MainContext::default().spawn_local(async move {
                if !trusted(&bus, &invocation).await {
                    invocation.return_dbus_error(
                        "org.freedesktop.DBus.Error.AccessDenied",
                        "Only the desktop portal can call this interface",
                    );
                    return;
                }
                call(&method, parameters, invocation);
            });
        })
        .property(move |_, _, _, _, name| {
            let (_, value) = properties
                .iter()
                .find(|(property, _)| *property == name)
                .expect("gio only asks for properties the interface declares");
            value.to_variant()
        })
        .build()?)
}

pub async fn trusted(
    connection: &gio::DBusConnection,
    invocation: &gio::DBusMethodInvocation,
) -> bool {
    let Some(sender) = invocation.sender() else {
        return false;
    };
    connection
        .call_future(
            Some("org.freedesktop.DBus"),
            "/org/freedesktop/DBus",
            "org.freedesktop.DBus",
            "GetNameOwner",
            Some(&(DESKTOP,).to_variant()),
            None,
            gio::DBusCallFlags::NONE,
            -1,
        )
        .await
        .ok()
        .and_then(|reply| reply.get::<(String,)>())
        .is_some_and(|(owner,)| owner == sender)
}
