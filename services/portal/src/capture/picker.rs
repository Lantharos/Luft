use std::collections::HashMap;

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
    Remote,
}

impl Purpose {
    fn name(self) -> &'static str {
        match self {
            Self::Screencast => "screencast",
            Self::Screenshot => "screenshot",
            Self::Remote => "remote",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Source {
    Display(String),
    Window {
        identifier: String,
        app_id: String,
        title: String,
    },
    Remembered {
        app_id: String,
        title: String,
    },
}

impl Source {
    pub fn kind(&self) -> u32 {
        match self {
            Self::Display(_) => DISPLAYS,
            Self::Window { .. } | Self::Remembered { .. } => WINDOWS,
        }
    }
}

pub struct Choice<'a> {
    pub request: &'a str,
    pub app_id: &'a str,
    pub purpose: Purpose,
    pub types: u32,
    pub multiple: bool,
    pub devices: u32,
    pub clipboard: bool,
    pub remember: Option<bool>,
}

type Picked = (String, String, String, String);

pub struct Chosen {
    pub sources: Vec<Source>,
    pub confirmed: bool,
    pub devices: u32,
    pub clipboard: bool,
    pub remember: bool,
}

impl<'a> Choice<'a> {
    pub fn sources(request: &'a str, app_id: &'a str, purpose: Purpose, types: u32) -> Self {
        Self {
            request,
            app_id,
            purpose,
            types,
            multiple: false,
            devices: 0,
            clipboard: false,
            remember: None,
        }
    }

    fn extras(&self) -> HashMap<&'static str, Variant> {
        let mut extras = HashMap::from([
            ("devices", self.devices.to_variant()),
            ("clipboard", self.clipboard.to_variant()),
        ]);
        if let Some(remember) = self.remember {
            extras.insert("remember", remember.to_variant());
        }
        extras
    }
}

pub async fn choose(
    connection: &gio::DBusConnection,
    choice: Choice<'_>,
) -> anyhow::Result<Chosen> {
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
                    choice.extras(),
                )
                    .to_variant(),
            ),
            Some(VariantTy::new("(a(ssss)a{sv})")?),
            gio::DBusCallFlags::NONE,
            NO_TIMEOUT,
        )
        .await?;
    let (chosen, answered): (Vec<Picked>, HashMap<String, Variant>) = reply
        .get()
        .ok_or_else(|| anyhow::anyhow!("Roof answered with something else"))?;
    let answer = |key: &str| {
        answered
            .get(key)
            .and_then(Variant::get::<bool>)
            .unwrap_or(false)
    };
    let sources = chosen
        .into_iter()
        .filter_map(|(kind, id, app_id, title)| match kind.as_str() {
            "output" => Some(Source::Display(id)),
            "window" => Some(Source::Window {
                identifier: id,
                app_id,
                title,
            }),
            _ => None,
        })
        .collect();
    Ok(Chosen {
        sources,
        confirmed: !answered.is_empty(),
        devices: answered
            .get("devices")
            .and_then(Variant::get::<u32>)
            .unwrap_or(0),
        clipboard: answer("clipboard"),
        remember: answer("remember"),
    })
}

pub struct Placed {
    pub name: String,
    pub rect: (u32, u32, u32, u32),
}

pub async fn pick_color(
    connection: &gio::DBusConnection,
    request: &str,
    screenshot: &str,
    layout: &[Placed],
) -> anyhow::Result<Option<(f64, f64, f64)>> {
    let layout: Vec<(String, u32, u32, u32, u32)> = layout
        .iter()
        .map(|placed| {
            let (x, y, width, height) = placed.rect;
            (placed.name.clone(), x, y, width, height)
        })
        .collect();
    let reply = connection
        .call_future(
            Some(ROOF),
            PATH,
            INTERFACE,
            "PickColor",
            Some(&(request, screenshot, layout).to_variant()),
            Some(VariantTy::new("(b(ddd))")?),
            gio::DBusCallFlags::NONE,
            NO_TIMEOUT,
        )
        .await?;
    let (picked, color): (bool, (f64, f64, f64)) = reply
        .get()
        .ok_or_else(|| anyhow::anyhow!("Roof answered with something else"))?;
    Ok(picked.then_some(color))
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
