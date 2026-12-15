use std::rc::Rc;

use gio::glib::{self, Variant};
use gio::prelude::*;

use super::kestrel::{screenshot, screenshot_path};
use super::picker::{self, Choice, DISPLAYS, Purpose, WINDOWS};
use crate::portal::{
    CANCELLED, ENDED, Exported, Results, SUCCESS, option, register, respond, unknown,
};

const SCREENSHOT: &str = "org.freedesktop.impl.portal.Screenshot";
const VERSION: u32 = 2;
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Screenshot">
  <method name="Screenshot">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="PickColor">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <property name="version" type="u" access="read"/>
</interface></node>"#;

pub struct ScreenshotPortal {
    connection: gio::DBusConnection,
}

impl ScreenshotPortal {
    pub fn new(connection: gio::DBusConnection) -> Rc<Self> {
        Rc::new(Self { connection })
    }

    pub fn register(self: &Rc<Self>) -> anyhow::Result<gio::RegistrationId> {
        let portal = self.clone();
        register(
            &self.connection,
            XML,
            SCREENSHOT,
            move |method, parameters, invocation| portal.call(method, &parameters, invocation),
            &[("version", VERSION)],
        )
    }

    fn call(
        self: &Rc<Self>,
        method: &str,
        parameters: &Variant,
        invocation: gio::DBusMethodInvocation,
    ) {
        let Some((handle, app_id, _, options)) =
            parameters.get::<(glib::variant::ObjectPath, String, String, Results)>()
        else {
            return unknown(invocation, method);
        };
        match method {
            "Screenshot" => {
                let portal = self.clone();
                glib::spawn_future_local(async move {
                    let interactive = option::<bool>(&options, "interactive").unwrap_or(false);
                    let (code, results) = portal.take(handle.as_str(), &app_id, interactive).await;
                    respond(invocation, code, results);
                });
            }
            "PickColor" => {
                let portal = self.clone();
                glib::spawn_future_local(async move {
                    let (code, results) = portal.pick(handle.as_str(), &app_id).await;
                    respond(invocation, code, results);
                });
            }
            _ => unknown(invocation, method),
        }
    }

    async fn pick(&self, handle: &str, app_id: &str) -> (u32, Results) {
        let connection = self.connection.clone();
        let request = handle.to_owned();
        let _request = match Exported::request(&self.connection, handle, move || {
            picker::cancel(&connection, &request)
        }) {
            Ok(request) => request,
            Err(error) => return failed(app_id, &error),
        };
        let picked = async {
            let path = screenshot_path()?;
            let layout = screenshot(None, &path).await;
            let picked = match layout {
                Ok(layout) => {
                    let shown = path.to_string_lossy();
                    picker::pick_color(&self.connection, handle, &shown, &layout).await
                }
                Err(error) => Err(error),
            };
            let _ = std::fs::remove_file(&path);
            picked
        };
        match picked.await {
            Ok(Some(color)) => (
                SUCCESS,
                Results::from([("color".into(), color.to_variant())]),
            ),
            Ok(None) => (CANCELLED, Results::new()),
            Err(error) => failed(app_id, &error),
        }
    }

    async fn take(&self, handle: &str, app_id: &str, interactive: bool) -> (u32, Results) {
        let connection = self.connection.clone();
        let request = handle.to_owned();
        let _request = match Exported::request(&self.connection, handle, move || {
            picker::cancel(&connection, &request)
        }) {
            Ok(request) => request,
            Err(error) => return failed(app_id, &error),
        };
        let chosen = if interactive {
            let choice = Choice {
                request: handle,
                app_id,
                purpose: Purpose::Screenshot,
                types: DISPLAYS | WINDOWS,
                multiple: false,
            };
            match picker::choose(&self.connection, choice).await {
                Ok(mut sources) if !sources.is_empty() => Some(sources.remove(0)),
                Ok(_) => return (CANCELLED, Results::new()),
                Err(error) => return failed(app_id, &error),
            }
        } else {
            None
        };
        let taken = async {
            let path = screenshot_path()?;
            screenshot(chosen.as_ref(), &path).await?;
            anyhow::Ok(gio::File::for_path(&path).uri())
        };
        match taken.await {
            Ok(uri) => (SUCCESS, Results::from([("uri".into(), uri.to_variant())])),
            Err(error) => failed(app_id, &error),
        }
    }
}

fn failed(app_id: &str, error: &anyhow::Error) -> (u32, Results) {
    eprintln!("luft-portal: couldn't take a screenshot for {app_id}: {error}");
    (ENDED, Results::new())
}
