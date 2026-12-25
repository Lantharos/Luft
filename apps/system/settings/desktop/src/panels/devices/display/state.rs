use luft_app::dbus;
use serde::Serialize;
use specta::Type;
use zbus::Proxy;

const NAME: &str = "com.lantharos.Roof.Displays";
const PATH: &str = "/com/lantharos/Roof/Displays";
type Identity = (String, String, String, String);
type ModeInfo = (String, i32, i32, i32, bool, bool, bool);
type Position = (i32, i32, f64, u32);
type MonitorInfo = (Identity, bool, bool, bool, Position, Vec<ModeInfo>);

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Displays {
    serial: u32,
    monitors: Vec<Monitor>,
    logical: Vec<LogicalMonitor>,
    orientation_managed: bool,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct Monitor {
    connector: String,
    key: String,
    name: String,
    builtin: bool,
    modes: Vec<Mode>,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct Mode {
    id: String,
    width: i32,
    height: i32,
    refresh: f64,
    preferred_scale: f64,
    scales: Vec<f64>,
    preferred: bool,
    current: bool,
    variable: bool,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct LogicalMonitor {
    x: i32,
    y: i32,
    scale: f64,
    transform: u32,
    primary: bool,
    monitors: Vec<String>,
    direct_input: bool,
}

pub async fn proxy() -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::session().await?, NAME, PATH, NAME)
        .await
        .map_err(|error| error.to_string())
}

fn mode(
    (id, width, height, millihertz, preferred, current, variable): ModeInfo,
    scale: f64,
    shown: (i32, i32),
) -> Mode {
    let mut scales: Vec<_> = (4..=16)
        .map(|i| f64::from(i) / 4.)
        .filter(|s| *s == 1. || (f64::from(width) / s >= 800. && f64::from(height) / s >= 480.))
        .collect();
    let preferred_scale = if (width, height) == shown {
        if !scales.contains(&scale) {
            scales.push(scale);
            scales.sort_by(f64::total_cmp);
        }
        scale
    } else {
        let wanted = scale * f64::from(width) / f64::from(shown.0);
        scales.iter().copied().fold(1., |best, s| {
            if (s - wanted).abs() < (best - wanted).abs() {
                s
            } else {
                best
            }
        })
    };
    Mode {
        id,
        width,
        height,
        refresh: f64::from(millihertz) / 1000.,
        preferred_scale,
        scales,
        preferred,
        current,
        variable,
    }
}

fn modes(list: Vec<ModeInfo>, scale: f64) -> Vec<Mode> {
    let shown = list
        .iter()
        .find(|mode| mode.5)
        .or_else(|| list.iter().find(|mode| mode.4))
        .or(list.first())
        .map_or((0, 0), |mode| (mode.1, mode.2));
    list.into_iter()
        .map(|info| mode(info, scale, shown))
        .collect()
}

pub async fn current() -> Result<Displays, String> {
    let (serial, orientation_managed, heads): (u32, bool, Vec<MonitorInfo>) = proxy()
        .await?
        .call("State", &())
        .await
        .map_err(|error| error.to_string())?;
    let mut monitors = Vec::new();
    let mut logical: Vec<LogicalMonitor> = Vec::new();
    for (
        (connector, make, model, serial),
        builtin,
        enabled,
        direct,
        (x, y, scale, transform),
        modes,
    ) in heads
    {
        if enabled {
            if let Some(group) = logical.iter_mut().find(|g| g.x == x && g.y == y) {
                group.monitors.push(connector.clone());
                group.direct_input |= direct;
            } else {
                logical.push(LogicalMonitor {
                    x,
                    y,
                    scale,
                    transform,
                    primary: logical.is_empty(),
                    monitors: vec![connector.clone()],
                    direct_input: direct,
                });
            }
        }
        let name = format!("{make} {model}").trim().to_owned();
        monitors.push(Monitor {
            key: format!("{make}:{model}:{serial}"),
            name: if name.is_empty() {
                connector.clone()
            } else {
                name
            },
            builtin,
            connector,
            modes: self::modes(modes, scale),
        });
    }
    Ok(Displays {
        serial,
        monitors,
        logical,
        orientation_managed,
    })
}
