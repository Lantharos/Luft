use gio::prelude::*;

const REQUEST: &str = "org.freedesktop.impl.portal.Request";
const SESSION: &str = "org.freedesktop.impl.portal.Session";
const SESSION_VERSION: u32 = 1;
const XML: &str = r#"<node>
  <interface name="org.freedesktop.impl.portal.Request"><method name="Close"/></interface>
  <interface name="org.freedesktop.impl.portal.Session">
    <method name="Close"/>
    <signal name="Closed"/>
    <property name="version" type="u" access="read"/>
  </interface>
</node>"#;

pub struct Exported {
    connection: gio::DBusConnection,
    path: String,
    registration: Option<gio::RegistrationId>,
}

impl Exported {
    pub fn request(
        connection: &gio::DBusConnection,
        path: &str,
        closed: impl Fn() + 'static,
    ) -> anyhow::Result<Self> {
        Self::export(connection, path, REQUEST, closed)
    }

    pub fn session(
        connection: &gio::DBusConnection,
        path: &str,
        closed: impl Fn() + 'static,
    ) -> anyhow::Result<Self> {
        Self::export(connection, path, SESSION, closed)
    }

    pub fn announce_closed(&self) {
        let sent = self
            .connection
            .emit_signal(None, &self.path, SESSION, "Closed", None);
        if let Err(error) = sent {
            eprintln!(
                "luft-portal: couldn't announce that {} closed: {error}",
                self.path
            );
        }
    }

    fn export(
        connection: &gio::DBusConnection,
        path: &str,
        name: &str,
        closed: impl Fn() + 'static,
    ) -> anyhow::Result<Self> {
        let node = gio::DBusNodeInfo::for_xml(XML)?;
        let interface = node
            .lookup_interface(name)
            .ok_or_else(|| anyhow::anyhow!("the {name} interface is missing"))?;
        let bus = connection.clone();
        let closed = std::rc::Rc::new(closed);
        let registration = connection
            .register_object(path, &interface)
            .method_call(move |_, _, _, _, _, _, invocation| {
                let bus = bus.clone();
                let closed = closed.clone();
                gio::glib::MainContext::default().spawn_local(async move {
                    if !super::trusted(&bus, &invocation).await {
                        invocation.return_dbus_error(
                            "org.freedesktop.DBus.Error.AccessDenied",
                            "Only the desktop portal can close this object",
                        );
                        return;
                    }
                    invocation.return_value(None);
                    closed();
                });
            })
            .property(|_, _, _, _, _| SESSION_VERSION.to_variant())
            .build()?;
        Ok(Self {
            connection: connection.clone(),
            path: path.to_owned(),
            registration: Some(registration),
        })
    }
}

impl Drop for Exported {
    fn drop(&mut self) {
        if let Some(registration) = self.registration.take() {
            let _ = self.connection.unregister_object(registration);
        }
    }
}
