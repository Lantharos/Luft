use std::collections::HashMap;

use gio::glib::{Variant, VariantTy};
use gio::prelude::*;

const NAME: &str = "com.lantharos.Roof.Appearance";
const PATH: &str = "/com/lantharos/Roof/Appearance";
const PROPERTIES: &str = "org.freedesktop.DBus.Properties";
const ACCENT: &str = "AccentColor";

pub type Rgb = [u8; 3];

pub struct Accent {
    _changes: gio::SignalSubscription,
    _owners: gio::SignalSubscription,
}

fn parsed(hex: &str) -> Option<Rgb> {
    let digits = hex.strip_prefix('#').filter(|digits| digits.len() == 6)?;
    let channel = |at: usize| u8::from_str_radix(&digits[at..at + 2], 16).ok();
    Some([channel(0)?, channel(2)?, channel(4)?])
}

fn read(connection: &gio::DBusConnection, changed: impl Fn(Option<Rgb>) + 'static) {
    connection.call(
        Some(NAME),
        PATH,
        PROPERTIES,
        "Get",
        Some(&(NAME, ACCENT).to_variant()),
        VariantTy::new("(v)").ok(),
        gio::DBusCallFlags::NO_AUTO_START,
        -1,
        gio::Cancellable::NONE,
        move |reply| {
            let hex = reply
                .ok()
                .and_then(|reply| reply.get::<(Variant,)>())
                .and_then(|(value,)| value.get::<String>());
            changed(hex.as_deref().and_then(parsed));
        },
    );
}

pub fn follow(
    connection: &gio::DBusConnection,
    changed: impl Fn(Option<Rgb>) + Clone + 'static,
) -> Accent {
    let announced = changed.clone();
    let changes = connection.subscribe_to_signal(
        Some(NAME),
        Some(PROPERTIES),
        Some("PropertiesChanged"),
        Some(PATH),
        Some(NAME),
        gio::DBusSignalFlags::NONE,
        move |signal| {
            let Some((_, properties, _)) =
                signal
                    .parameters
                    .get::<(String, HashMap<String, Variant>, Vec<String>)>()
            else {
                return;
            };
            if let Some(hex) = properties
                .get(ACCENT)
                .and_then(|value| value.get::<String>())
            {
                announced(parsed(&hex));
            }
        },
    );
    let owners = connection.subscribe_to_signal(
        Some("org.freedesktop.DBus"),
        Some("org.freedesktop.DBus"),
        Some("NameOwnerChanged"),
        Some("/org/freedesktop/DBus"),
        Some(NAME),
        gio::DBusSignalFlags::NONE,
        {
            let changed = changed.clone();
            move |signal| read(signal.connection, changed.clone())
        },
    );
    read(connection, changed);
    Accent {
        _changes: changes,
        _owners: owners,
    }
}

pub fn variant([red, green, blue]: Rgb) -> Variant {
    let unit = |channel: u8| f64::from(channel) / 255.0;
    (unit(red), unit(green), unit(blue)).to_variant()
}
