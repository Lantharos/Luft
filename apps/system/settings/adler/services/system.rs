use gio::{glib, prelude::*};
use serde_json::json;
use std::fs;

use crate::Sender;

fn hardware(file: &str, key: &str) -> Option<String> {
    let contents = fs::read_to_string(file).ok()?;
    contents.lines().find_map(|line| {
        let (name, value) = line.split_once(':')?;
        (name.trim() == key).then(|| value.trim().to_owned())
    })
}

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
    let memory = hardware("/proc/meminfo", "MemTotal")
        .and_then(|s| s.split_whitespace().next()?.parse::<u64>().ok())
        .map(|kb| glib::format_size_full(kb * 1024, glib::FormatSizeFlags::IEC_UNITS).to_string());
    let storage = gio::File::for_path(glib::home_dir())
        .query_filesystem_info("filesystem::size,filesystem::free", gio::Cancellable::NONE)
        .ok()
        .map(|info| {
            let size = info.attribute_uint64("filesystem::size");
            let free = info.attribute_uint64("filesystem::free");
            json!({"size":glib::format_size(size).as_str(), "free":glib::format_size(free).as_str(), "used":1.0-free as f64 / size.max(1) as f64})
        });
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
            "cpu":hardware("/proc/cpuinfo","model name"),
            "memory": memory,
            "storage": storage,
            "page":page,
            "hidden":policy.settings.hidden,
            "language":policy.region.language,
            "timezone":policy.region.time_zone,
            "preview":preview(),
        }),
    );
}
