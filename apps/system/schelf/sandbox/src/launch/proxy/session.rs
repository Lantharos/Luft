use std::path::PathBuf;

use luft_software::apps::appimage::{given_to_every_app, talk_target};

const ADDRESS: &str = "DBUS_SESSION_BUS_ADDRESS";

/// Names every sandboxed app may call besides its own.
pub const TALK: [&str; 4] = [
    "org.freedesktop.portal.*",
    "org.freedesktop.Notifications",
    "org.freedesktop.secrets",
    "org.kde.StatusNotifierWatcher",
];

const APPEARANCE: &str = "com.lantharos.Roof.Appearance";
const PALETTE_PATH: &str = "/com/lantharos/Roof/Appearance";
const PALETTE_CALLS: [&str; 2] = ["Get", "GetAll"];
const CALLS: [(&str, &str); 3] = [
    (
        "com.lantharos.Roof.Share",
        "com.lantharos.Roof.Share.Send@/com/lantharos/Roof/Share",
    ),
    (
        "com.lantharos.Roof.Sounds",
        "com.lantharos.Roof.Sounds.Play@/com/lantharos/Roof/Sounds",
    ),
    (
        "com.lantharos.Roof",
        "com.lantharos.Roof.WindowCapture.RequestAccess@/com/lantharos/Roof/WindowCapture",
    ),
];

/// Where the session bus listens.
pub(super) fn bus() -> Option<PathBuf> {
    super::path_of(&std::env::var(ADDRESS).ok()?)
}

pub(super) fn rules(id: &str, talk: &[String], own: &[String]) -> Vec<String> {
    let mut rules = vec![
        "--filter".to_owned(),
        format!("--own={id}"),
        format!("--own={id}.*"),
    ];
    rules.extend(own.iter().map(|name| format!("--own={name}")));
    rules.extend(TALK.iter().map(|name| format!("--talk={name}")));
    rules.extend(
        talk.iter()
            .filter(|entry| !given_to_every_app(entry))
            .flat_map(|entry| match talk_target(entry) {
                (name, None) => vec![format!("--talk={name}")],
                (name, Some(path)) => vec![
                    format!("--call={name}=*@{path}"),
                    format!("--broadcast={name}=*@{path}"),
                ],
            }),
    );
    rules.extend(PALETTE_CALLS.iter().map(|method| {
        format!("--call={APPEARANCE}=org.freedesktop.DBus.Properties.{method}@{PALETTE_PATH}")
    }));
    rules.push(format!(
        "--broadcast={APPEARANCE}=org.freedesktop.DBus.Properties.PropertiesChanged@{PALETTE_PATH}"
    ));
    rules.extend(CALLS.map(|(name, call)| format!("--call={name}={call}")));
    rules
}
