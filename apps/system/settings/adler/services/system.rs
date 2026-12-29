use gio::glib;
use serde_json::json;

use crate::Sender;

pub(super) fn preview() -> bool {
    std::env::var_os("GSETTINGS_BACKEND").is_some_and(|s| s == "memory")
}

pub(super) fn identify(out: &Sender) {
    if !preview() {
        let target = out.clone();
        luft_dbus::runtime::spawn(settings_lib::hardware::observe(move |state| {
            target.send("settings.hardware", &state);
        }));
    }
    let policy = luft_policy::Policy::load();
    let page = std::env::args().nth(1);
    out.send(
        "settings.system",
        &json!({
            "name":glib::host_name().as_str(),
            "screenReader":glib::find_program_in_path("orca").is_some(),
            "user":glib::real_name().to_string_lossy(),
            "login":glib::user_name().to_string_lossy(),
            "os":glib::os_info("PRETTY_NAME").as_deref(),
            "page":page,
            "hidden":policy.settings.hidden,
            "oneApp": matches!(settings_lib::confinement(),Some(settings_lib::Confinement::OneApp)),
            "language":policy.region.language,
            "timezone":policy.region.time_zone,
            "preview":preview(),
        }),
    );
}
