use std::collections::HashMap;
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

type Choice = (String, String, Vec<(String, String)>, String);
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
            let (code, results) = match portal.ask(asked).await {
                Ok((true, choices)) => (SUCCESS, choices),
                Ok((false, _)) => (CANCELLED, Results::new()),
                Err(error) => {
                    eprintln!("luft-portal: couldn't ask for access: {error}");
                    (ENDED, Results::new())
                }
            };
            respond(invocation, code, results);
        });
    }

    async fn ask(&self, asked: Asked) -> anyhow::Result<(bool, Results)> {
        let (handle, app_id, _, title, subtitle, body, options) = asked;
        let connection = self.connection.clone();
        let request = handle.as_str().to_owned();
        let _request = Exported::request(&self.connection, handle.as_str(), move || {
            cancel(&connection, &request)
        })?;
        let text = |key: &str| option::<String>(&options, key).unwrap_or_default();
        let words = (
            title,
            subtitle,
            body,
            text("grant_label"),
            text("deny_label"),
            text("icon"),
        );
        let choices: Vec<(String, String, bool)> = option::<Vec<Choice>>(&options, "choices")
            .unwrap_or_default()
            .into_iter()
            .filter(|(_, _, offered, _)| offered.is_empty())
            .map(|(id, label, _, initial)| (id, label, initial == "true"))
            .collect();
        let reply = self
            .connection
            .call_future(
                Some(ROOF),
                ROOF_PATH,
                ROOF_ACCESS,
                "Ask",
                Some(&(handle.as_str(), &app_id, words, choices).to_variant()),
                Some(VariantTy::new("(ba{sb})")?),
                gio::DBusCallFlags::NONE,
                NO_TIMEOUT,
            )
            .await?;
        let (allowed, picked): (bool, HashMap<String, bool>) = reply
            .get()
            .ok_or_else(|| anyhow::anyhow!("Roof answered with something else"))?;
        let picked: Vec<(String, String)> = picked
            .into_iter()
            .map(|(id, checked)| (id, checked.to_string()))
            .collect();
        let results = Results::from([("choices".into(), picked.to_variant())]);
        Ok((allowed, results))
    }
}

fn cancel(connection: &gio::DBusConnection, request: &str) {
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
