use gio::glib;
use luft_dbus::runtime::{handle, spawn};
use luft_policy::{Follow, Policy};
use serde_json::json;

use crate::Sender;

pub(super) fn preview() -> bool {
    std::env::var_os("GSETTINGS_BACKEND").is_some_and(|s| s == "memory")
}

pub fn arguments() -> Vec<String> {
    use gio::prelude::FileExt;
    std::env::args_os()
        .skip(1)
        .filter_map(|arg| {
            if arg.as_encoded_bytes().starts_with(b"-") {
                return None;
            }
            let text = arg.to_str()?;
            if text.starts_with("file:") || text.to_ascii_lowercase().ends_with(".luft-theme") {
                if text.starts_with("file:") && url::Url::parse(text).ok()?.host().is_some() {
                    return None;
                }
                let path = gio::File::for_commandline_arg(&arg).path()?;
                if path.extension()?.eq_ignore_ascii_case("luft-theme") {
                    return path.into_os_string().into_string().ok();
                }
                return None;
            }
            let target = text
                .strip_prefix("luft-settings:")
                .unwrap_or(text)
                .trim_start_matches("//");
            let path = target.split(['?', '#']).next()?.trim_end_matches('/');
            percent_encoding::percent_decode_str(path)
                .decode_utf8()
                .ok()
                .map(|s| s.into_owned())
        })
        .collect()
}

pub fn activate(out: &Sender, args: Vec<String>) {
    if !args.is_empty() {
        out.send("settings.activate", &args);
    }
}

pub(super) fn identify(out: &Sender, args: Vec<String>) {
    if !preview() {
        let target = out.clone();
        luft_dbus::runtime::spawn(settings_lib::hardware::observe(move |state| {
            target.send("settings.hardware", &state);
        }));
    }
    observe_policy(out);

    out.send(
        "settings.system",
        &json!({
            "name":glib::host_name().as_str(),
            "screenReader":glib::find_program_in_path("orca").is_some(),
            "user":glib::real_name().to_string_lossy(),
            "login":glib::user_name().to_string_lossy(),
            "os":glib::os_info("PRETTY_NAME").as_deref(),
            "args":args,
            "preview":preview(),
        }),
    );
}

fn publish(out: &Sender, policy: &Policy) {
    out.send(
        "settings.policy",
        &json!({
            "hidden":policy.settings.hidden,
            "kiosk":policy.kiosk.account,
            "oneAppAccounts":policy.one_app.accounts,
            "oneApp": matches!(settings_lib::confinement(),Some(settings_lib::Confinement::OneApp)),
            "language":policy.region.language,
            "timezone":policy.region.time_zone,
        }),
    );
}

fn observe_policy(out: &Sender) {
    let _runtime = handle().enter();
    let Ok(mut updates) = Follow::start() else {
        return publish(out, &Policy::load());
    };
    publish(out, updates.current());
    let out = out.clone();
    spawn(async move {
        while let Ok(policy) = updates.changed().await {
            publish(&out, policy);
        }
    });
}
