use gio::glib::{Variant, VariantTy};
use gio::prelude::*;

const ROOF: &str = "com.lantharos.Roof";
const PATH: &str = "/com/lantharos/Roof/Capture";
const INTERFACE: &str = "com.lantharos.Roof.Capture";
const NO_TIMEOUT: i32 = i32::MAX;

pub const DISPLAYS: u32 = 1;
pub const WINDOWS: u32 = 2;

#[derive(Clone, Copy)]
pub enum Purpose {
    Screencast,
    Screenshot,
}

impl Purpose {
    fn name(self) -> &'static str {
        match self {
            Self::Screencast => "screencast",
            Self::Screenshot => "screenshot",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Source {
    Display(String),
    Window(String),
}

impl Source {
    pub fn kind(&self) -> u32 {
        match self {
            Self::Display(_) => DISPLAYS,
            Self::Window(_) => WINDOWS,
        }
    }
}

pub struct Choice<'a> {
    pub request: &'a str,
    pub app_id: &'a str,
    pub purpose: Purpose,
    pub types: u32,
    pub multiple: bool,
}

pub async fn choose(
    connection: &gio::DBusConnection,
    choice: Choice<'_>,
) -> anyhow::Result<Vec<Source>> {
    let reply = connection
        .call_future(
            Some(ROOF),
            PATH,
            INTERFACE,
            "Choose",
            Some(
                &(
                    choice.request,
                    choice.app_id,
                    (choice.purpose.name(), choice.types, choice.multiple),
                )
                    .to_variant(),
            ),
            Some(VariantTy::new("(a(ss))")?),
            gio::DBusCallFlags::NONE,
            NO_TIMEOUT,
        )
        .await?;
    let (chosen,): (Vec<(String, String)>,) = reply
        .get()
        .ok_or_else(|| anyhow::anyhow!("Roof answered with something else"))?;
    Ok(chosen
        .into_iter()
        .filter_map(|(kind, id)| match kind.as_str() {
            "output" => Some(Source::Display(id)),
            "window" => Some(Source::Window(id)),
            _ => None,
        })
        .collect())
}

pub fn cancel(connection: &gio::DBusConnection, request: &str) {
    let arguments: Variant = (request,).to_variant();
    connection.call(
        Some(ROOF),
        PATH,
        INTERFACE,
        "Cancel",
        Some(&arguments),
        None,
        gio::DBusCallFlags::NO_AUTO_START,
        -1,
        gio::Cancellable::NONE,
        |_| {},
    );
}
