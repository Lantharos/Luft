use std::path::Path;

use gio::glib::{self, Variant};
use gio::prelude::*;

use super::{answer, roof};
use crate::portal::{Results, SUCCESS, option, unknown};

pub const INTERFACE: &str = "org.freedesktop.impl.portal.Account";
pub const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Account">
  <method name="GetUserInformation">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
</interface></node>"#;
const PICTURES: &str = "/var/lib/AccountsService/icons";

pub fn call(
    connection: &gio::DBusConnection,
    method: &str,
    parameters: &Variant,
    invocation: gio::DBusMethodInvocation,
) {
    let (Some((handle, app_id, _, options)), "GetUserInformation") = (
        parameters.get::<(glib::variant::ObjectPath, String, String, Results)>(),
        method,
    ) else {
        return unknown(invocation, method);
    };
    let connection = connection.clone();
    answer(invocation, async move {
        let reason = option::<String>(&options, "reason").unwrap_or_default();
        let shared = roof::confirm(
            &connection,
            handle.as_str(),
            "ShareAccount",
            (handle.as_str(), &app_id, reason).to_variant(),
        )
        .await;
        match roof::response(shared, "to share the account") {
            SUCCESS => (SUCCESS, person()),
            refused => (refused, Results::new()),
        }
    });
}

fn person() -> Results {
    let user = glib::user_name().to_string_lossy().into_owned();
    let real_name = glib::real_name().to_string_lossy().into_owned();
    let picture = Path::new(PICTURES).join(&user);
    let image = if picture.is_file() {
        gio::File::for_path(&picture).uri().into()
    } else {
        String::new()
    };
    Results::from([
        ("id".into(), user.to_variant()),
        (
            "name".into(),
            if real_name.is_empty() {
                &user
            } else {
                &real_name
            }
            .to_variant(),
        ),
        ("image".into(), image.to_variant()),
    ])
}
