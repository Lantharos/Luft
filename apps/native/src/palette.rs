use std::collections::HashMap;

use color::{Oklch, OpaqueColor};
use gio::{BusType, DBusProxy, DBusProxyFlags, prelude::*};
use serde_json::{Value, json};

const SERVICE: &str = "com.lantharos.Roof.Appearance";

/// The colour behind an app's content.
pub fn surface(colors: &HashMap<String, String>, dark: bool) -> Option<&String> {
    let surface = colors.get("surface")?;
    if dark && !is_black(surface)? {
        colors.get("surfaceContainer")
    } else {
        Some(surface)
    }
}

fn is_black(surface: &str) -> Option<bool> {
    Some(surface.parse::<OpaqueColor<Oklch>>().ok()?.components[0] == 0.0)
}

fn scheme(proxy: &DBusProxy, key: &str) -> Option<Value> {
    let colors = proxy
        .cached_property(key)?
        .get::<HashMap<String, String>>()?;
    let surface = colors.get("surface")?;
    let black = is_black(surface)?;
    let primary = colors.get("primary")?;
    let [light, chroma, hue] = primary.parse::<OpaqueColor<Oklch>>().ok()?.components;
    let plate = |offset: f32, saturation: f32| {
        let rgb = OpaqueColor::<Oklch>::new([
            (light.min(0.56) + offset).max(0.0),
            chroma.min(0.14) * saturation,
            hue,
        ])
        .to_rgba8();
        format!("#{:02x}{:02x}{:02x}", rgb.r, rgb.g, rgb.b)
    };
    Some(json!({
        "accent": primary,
        "secondary": colors.get("secondary")?,
        "tertiary": colors.get("tertiary")?,
        "surface": self::surface(&colors, key == "DarkColors")?,
        "recess": colors.get(if black { "surfaceContainer" } else if key == "DarkColors" { "surfaceDim" } else { "surfaceContainerLow" })?,
        "popup": colors.get(if key == "DarkColors" { "surfaceContainerHighest" } else { "surfaceContainerLowest" })?,
        "pressed": colors.get(if key == "DarkColors" { "surfaceVariant" } else { "surfaceContainerLowest" })?,
        "glass": format!("{}{}", surface, if key == "DarkColors" { "85" } else { "a8" }),
        "text": colors.get("onSurface")?,
        "soft": colors.get("onSurfaceVariant")?,
        "muted": colors.get("outline")?,
        "accentText": colors.get("onPrimary")?,
        "home": plate(0.06, 1.0),
        "connections": plate(-0.07, 1.0),
        "devices": plate(0.0, 1.0),
        "look": plate(0.1, 0.8),
        "protection": plate(-0.14, 1.0),
        "system": plate(-0.2, 0.5),
    }))
}

fn publish(proxy: &DBusProxy, out: &impl Fn(&Value)) {
    if let (Some(light), Some(dark)) = (scheme(proxy, "LightColors"), scheme(proxy, "DarkColors")) {
        out(&json!({"light":light,"dark":dark}));
    }
}

/// Says which colours apps have, now and each time they change.
pub async fn observe(out: impl Fn(&Value) + Send + Sync + 'static) -> Option<DBusProxy> {
    let proxy = DBusProxy::for_bus_future(
        BusType::Session,
        DBusProxyFlags::DO_NOT_AUTO_START,
        None,
        SERVICE,
        "/com/lantharos/Roof/Appearance",
        SERVICE,
    )
    .await
    .ok()?;
    publish(&proxy, &out);
    proxy.connect_g_properties_changed(move |proxy, _, _| publish(proxy, &out));
    Some(proxy)
}
