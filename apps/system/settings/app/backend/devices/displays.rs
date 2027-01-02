use adler::{App, Builder, Topic, Type, command, commands, topics};
use futures_util::StreamExt;
use luft_dbus::failed;
use serde::{Deserialize, Serialize};
use settings_lib::brightness::{self, Brightness};
use zbus::Proxy;
use zbus::proxy::MethodFlags;

use super::super::{following, outside};

const NAME: &str = "com.lantharos.Roof.Displays";
const PATH: &str = "/com/lantharos/Roof/Displays";

/// The displays and how they stand, unless the desktop doesn’t say.
static DISPLAYS: Topic<Option<Displays>> = Topic::new("displays");
/// How bright each display is.
static BRIGHTNESS: Topic<Option<Brightness>> = Topic::new("brightness");

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct Displays {
    /// Which state of the displays this is, for [`arrange_displays`].
    serial: u32,
    /// Whether the built-in display turns with the computer.
    rotates_itself: bool,
    displays: Vec<Display>,
}

#[derive(Serialize, Type)]
struct Display {
    id: String,
    /// The same for a display wherever it’s plugged in.
    key: String,
    name: String,
    builtin: bool,
    enabled: bool,
    /// Whether its touches reach the desktop as they are.
    direct: bool,
    x: i32,
    y: i32,
    scale: f64,
    /// Quarter turns.
    transform: u32,
    modes: Vec<Mode>,
}

#[derive(Serialize, Type)]
struct Mode {
    key: String,
    width: i32,
    height: i32,
    hz: f64,
    preferred: bool,
    current: bool,
    variable: bool,
}

/// Displays that show the same thing.
#[derive(Deserialize, Type)]
struct Placed {
    x: i32,
    y: i32,
    scale: f64,
    transform: u32,
    displays: Vec<Chosen>,
}

#[derive(Deserialize, Type)]
struct Chosen {
    id: String,
    mode: String,
}

type Identity = (String, String, String, String);
type Position = (i32, i32, f64, u32);
type RawMode = (String, i32, i32, i32, bool, bool, bool);
type RawDisplay = (Identity, bool, bool, bool, Position, Vec<RawMode>);

impl From<RawMode> for Mode {
    fn from((key, width, height, millihertz, preferred, current, variable): RawMode) -> Self {
        Self {
            key,
            width,
            height,
            hz: f64::from(millihertz) / 1000.0,
            preferred,
            current,
            variable,
        }
    }
}

impl From<RawDisplay> for Display {
    fn from((identity, builtin, enabled, direct, position, modes): RawDisplay) -> Self {
        let (id, make, model, serial) = identity;
        let (x, y, scale, transform) = position;
        let name = format!("{make} {model}");
        Self {
            key: [make, model, serial].join(":"),
            name: match name.trim() {
                "" => id.clone(),
                name => name.to_owned(),
            },
            id,
            builtin,
            enabled,
            direct,
            x,
            y,
            scale: if scale == 0.0 { 1.0 } else { scale },
            transform,
            modes: modes.into_iter().map(Mode::from).collect(),
        }
    }
}

async fn proxy() -> Result<Proxy<'static>, String> {
    Proxy::new(luft_dbus::session().await?, NAME, PATH, NAME)
        .await
        .map_err(failed)
}

async fn read(service: &Proxy<'_>) -> Result<Displays, String> {
    let (serial, rotates_itself, displays): (u32, bool, Vec<RawDisplay>) = service
        .call_with_flags("State", MethodFlags::NO_AUTO_START, &())
        .await
        .map_err(failed)?
        .expect("a call that waits for its answer");
    Ok(Displays {
        serial,
        rotates_itself,
        displays: displays.into_iter().map(Display::from).collect(),
    })
}

pub async fn follow(app: &App) {
    following(app, &DISPLAYS, async {
        let service = proxy().await?;
        let mut changes = service.receive_signal("Changed").await.map_err(failed)?;
        loop {
            app.send(&DISPLAYS, &read(&service).await.ok());
            if changes.next().await.is_none() {
                return Ok(());
            }
        }
    })
    .await;
}

pub async fn brightness(app: &App) {
    following(app, &BRIGHTNESS, async {
        brightness::observe(|current| app.send(&BRIGHTNESS, &Some(current))).await
    })
    .await;
}

/// Arranges the displays, which the person then keeps or takes back on the desktop.
#[command]
async fn arrange_displays(app: App, serial: u32, groups: Vec<Placed>) -> Result<(), String> {
    let groups: Vec<_> = groups
        .into_iter()
        .map(
            |Placed {
                 x,
                 y,
                 scale,
                 transform,
                 displays,
             }| {
                let displays: Vec<_> = displays
                    .into_iter()
                    .map(|Chosen { id, mode }| (id, mode))
                    .collect();
                (x, y, scale, transform, displays)
            },
        )
        .collect();
    let service = proxy().await?;
    service
        .call_method("Apply", &(serial, groups))
        .await
        .map_err(|error| luft_dbus::explain(&error))?;
    app.send(&DISPLAYS, &Some(read(&service).await?));
    Ok(())
}

#[command]
async fn set_brightness(display: String, level: f64) -> Result<(), String> {
    brightness::set(&display, level).await
}

pub fn displays(app: Builder) -> Builder {
    app.commands(outside(commands![arrange_displays, set_brightness]))
        .topics(topics![DISPLAYS, BRIGHTNESS])
}
