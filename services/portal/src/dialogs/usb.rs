use gio::glib::{self, Variant};
use gio::prelude::*;

use super::{answer, roof};
use crate::portal::{CANCELLED, ENDED, Results, SUCCESS, option, unknown};

pub const INTERFACE: &str = "org.freedesktop.impl.portal.Usb";
pub const PROPERTIES: &[(&str, u32)] = &[("version", 1)];
pub const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Usb">
  <method name="AcquireDevices">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
    <arg type="a(sa{sv}a{sv})" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <property name="version" type="u" access="read"/>
</interface></node>"#;
const MODEL: [&str; 3] = ["ID_MODEL_FROM_DATABASE", "ID_MODEL_ENC", "ID_MODEL_ID"];
const VENDOR: [&str; 3] = ["ID_VENDOR_FROM_DATABASE", "ID_VENDOR_ENC", "ID_VENDOR_ID"];
const SERIAL: [&str; 1] = ["ID_SERIAL_SHORT"];

type Device = (String, Results, Results);
type Asked = (
    glib::variant::ObjectPath,
    String,
    String,
    Vec<Device>,
    Results,
);

pub fn call(
    connection: &gio::DBusConnection,
    method: &str,
    parameters: &Variant,
    invocation: gio::DBusMethodInvocation,
) {
    let (Some((handle, _, app_id, devices, _)), "AcquireDevices") =
        (parameters.get::<Asked>(), method)
    else {
        return unknown(invocation, method);
    };
    let connection = connection.clone();
    answer(invocation, async move {
        let shown: Vec<(String, String, String, String)> = devices
            .iter()
            .map(|(id, info, _)| {
                let properties = option::<Results>(info, "properties").unwrap_or_default();
                let pick = |keys: &[&str]| {
                    keys.iter()
                        .filter_map(|key| option::<String>(&properties, key))
                        .map(|value| udev(&value))
                        .find(|value| !value.is_empty())
                        .unwrap_or_default()
                };
                (id.clone(), pick(&MODEL), pick(&VENDOR), pick(&SERIAL))
            })
            .collect();
        let chosen = roof::ask(
            &connection,
            handle.as_str(),
            "ChooseDevices",
            (handle.as_str(), &app_id, shown).to_variant(),
            "(as)",
        )
        .await;
        match chosen.map(|reply| reply.get::<(Vec<String>,)>()) {
            Ok(Some((chosen,))) if !chosen.is_empty() => {
                let granted: Vec<(String, Results)> = devices
                    .into_iter()
                    .filter(|(id, _, _)| chosen.contains(id))
                    .map(|(id, _, access)| (id, access))
                    .collect();
                (
                    SUCCESS,
                    Results::from([("devices".into(), granted.to_variant())]),
                )
            }
            Ok(_) => (CANCELLED, Results::new()),
            Err(error) => {
                eprintln!("luft-portal: couldn't ask for USB devices: {error}");
                (ENDED, Results::new())
            }
        }
    });
}

fn udev(text: &str) -> String {
    let mut decoded = Vec::with_capacity(text.len());
    let mut rest = text.as_bytes();
    while let Some((&byte, after)) = rest.split_first() {
        let escaped = after
            .strip_prefix(b"x")
            .and_then(|hex| hex.get(..2))
            .and_then(|hex| std::str::from_utf8(hex).ok())
            .and_then(|hex| u8::from_str_radix(hex, 16).ok());
        match (byte, escaped) {
            (b'\\', Some(value)) => {
                decoded.push(value);
                rest = &after[3..];
            }
            _ => {
                decoded.push(byte);
                rest = after;
            }
        }
    }
    String::from_utf8_lossy(&decoded).trim().to_owned()
}

#[cfg(test)]
mod tests {
    use super::udev;

    #[test]
    fn decodes_udev_escapes() {
        assert_eq!(udev("USB\\x20Flash\\x20Drive\\x20\\x20"), "USB Flash Drive");
    }
}
