use std::fmt::Write;

use gio::glib::{self, Variant};
use gio::prelude::*;

use crate::portal::{ENDED, Results, SUCCESS, option, respond, unknown};

pub const INTERFACE: &str = "org.freedesktop.impl.portal.Email";
pub const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Email">
  <method name="ComposeEmail">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
    <arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
</interface></node>"#;

type Asked = (glib::variant::ObjectPath, String, String, Results);

pub fn call(
    _connection: &gio::DBusConnection,
    method: &str,
    parameters: &Variant,
    invocation: gio::DBusMethodInvocation,
) {
    if method != "ComposeEmail" {
        return unknown(invocation, method);
    }
    let Some((_, _, _, options)) = parameters.get::<Asked>() else {
        return unknown(invocation, method);
    };
    let Some(mailer) = gio::AppInfo::default_for_uri_scheme("mailto") else {
        return respond(invocation, ENDED, Results::new());
    };
    let uri = mailto_uri(&options);
    let code = match mailer.launch_uris(&[&uri], None::<&gio::AppLaunchContext>) {
        Ok(()) => SUCCESS,
        Err(_) => ENDED,
    };
    respond(invocation, code, Results::new());
}

fn escape(text: &str, allowed: &[u8]) -> String {
    let mut escaped = String::with_capacity(text.len());
    for &byte in text.as_bytes() {
        if byte.is_ascii_alphanumeric() || b"-._~".contains(&byte) || allowed.contains(&byte) {
            escaped.push(byte.into());
        } else {
            let _ = write!(escaped, "%{byte:02X}");
        }
    }
    escaped
}

fn addresses(addresses: &[String]) -> String {
    addresses
        .iter()
        .map(|address| escape(address, b"@"))
        .collect::<Vec<_>>()
        .join(",")
}

fn mailto_uri(options: &Results) -> String {
    let mut recipients: Vec<String> = option::<String>(options, "address").into_iter().collect();
    recipients.extend(option::<Vec<String>>(options, "addresses").unwrap_or_default());
    recipients.retain(|address| !address.is_empty());
    let mut fields = Vec::new();
    for key in ["cc", "bcc"] {
        let copied = option::<Vec<String>>(options, key).unwrap_or_default();
        if !copied.is_empty() {
            fields.push(format!("{key}={}", addresses(&copied)));
        }
    }
    for key in ["subject", "body"] {
        if let Some(text) = option::<String>(options, key).filter(|text| !text.is_empty()) {
            fields.push(format!("{key}={}", escape(&text, b"")));
        }
    }
    for path in option::<Vec<String>>(options, "attachments").unwrap_or_default() {
        fields.push(format!("attachment={}", escape(&path, b"/")));
    }
    let query = if fields.is_empty() {
        String::new()
    } else {
        format!("?{}", fields.join("&"))
    };
    format!("mailto:{}{query}", addresses(&recipients))
}
