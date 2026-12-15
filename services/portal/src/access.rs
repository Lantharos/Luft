use std::rc::Rc;

use gio::glib::{self, Variant, VariantTy};
use gio::prelude::*;

use crate::portal::{
    CANCELLED, ENDED, Exported, Results, SUCCESS, option, register, respond, unknown,
};

const ACCESS: &str = "org.freedesktop.impl.portal.Access";
const ROOF: &str = "com.lantharos.Roof";
const ROOF_PATH: &str = "/com/lantharos/Roof/Access";
const ROOF_ACCESS: &str = "com.lantharos.Roof.Access";
const NO_TIMEOUT: i32 = i32::MAX;
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Access">
  <method name="AccessDialog">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
    <arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
</interface></node>"#;

type Asked = (
    glib::variant::ObjectPath,
    String,
    String,
    String,
    String,
    String,
    Results,
);

pub struct AccessPortal {
    connection: gio::DBusConnection,
}

impl AccessPortal {
    pub fn new(connection: gio::DBusConnection) -> Rc<Self> {
        Rc::new(Self { connection })
    }

    pub fn register(self: &Rc<Self>) -> anyhow::Result<gio::RegistrationId> {
        let portal = self.clone();
        register(
            &self.connection,
            XML,
            ACCESS,
            move |method, parameters, invocation| portal.call(method, &parameters, invocation),
            &[],
        )
    }

    fn call(
        self: &Rc<Self>,
        method: &str,
        parameters: &Variant,
        invocation: gio::DBusMethodInvocation,
    ) {
        let (Some(asked), "AccessDialog") = (parameters.get::<Asked>(), method) else {
            return unknown(invocation, method);
        };
        let portal = self.clone();
        glib::spawn_future_local(async move {
            let code = match portal.ask(asked).await {
                Ok(true) => SUCCESS,
                Ok(false) => CANCELLED,
                Err(error) => {
                    eprintln!("luft-portal: couldn't ask for access: {error}");
                    ENDED
                }
            };
            respond(invocation, code, Results::new());
        });
    }

    async fn ask(&self, asked: Asked) -> anyhow::Result<bool> {
        let (handle, app_id, _, title, subtitle, body, options) = asked;
        let connection = self.connection.clone();
        let request = handle.as_str().to_owned();
        let _request = Exported::request(&self.connection, handle.as_str(), move || {
            cancel(&connection, &request)
        })?;
        let text = |key: &str| option::<String>(&options, key).unwrap_or_default();
        ask(
            &self.connection,
            handle.as_str(),
            &app_id,
            (title, subtitle, body),
            (text("grant_label"), text("deny_label"), text("icon")),
        )
        .await
    }
}

pub async fn ask(
    connection: &gio::DBusConnection,
    request: &str,
    app_id: &str,
    words: (String, String, String),
    choices: (String, String, String),
) -> anyhow::Result<bool> {
    let reply = connection
        .call_future(
            Some(ROOF),
            ROOF_PATH,
            ROOF_ACCESS,
            "Ask",
            Some(&(request, app_id, words, choices).to_variant()),
            Some(VariantTy::new("(b)")?),
            gio::DBusCallFlags::NONE,
            NO_TIMEOUT,
        )
        .await?;
    Ok(reply.get::<(bool,)>().is_some_and(|(allowed,)| allowed))
}

pub fn cancel(connection: &gio::DBusConnection, request: &str) {
    connection.call(
        Some(ROOF),
        ROOF_PATH,
        ROOF_ACCESS,
        "Cancel",
        Some(&(request,).to_variant()),
        None,
        gio::DBusCallFlags::NO_AUTO_START,
        -1,
        gio::Cancellable::NONE,
        |_| {},
    );
}
