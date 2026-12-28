use serde_json::Value;

use super::settings::Values;

pub const INTERFACE: &str = "org.gnome.desktop.interface";
pub const BACKGROUND: &str = "org.gnome.desktop.background";
pub const KESTREL: &str = "com.lantharos.luft";
const GLASS: &str = "com.lantharos.luft.glass";
const DESKTOP: &str = "com.lantharos.luft.desktop";

pub const COLOR_SCHEME: &str = "color-scheme";
pub const DARK: &str = "prefer-dark";
pub const LIGHT: &str = "default";
pub const PICTURE: &str = "picture-uri";
pub const PICTURE_DARK: &str = "picture-uri-dark";
pub const LIVE: &str = "live-wallpaper";
pub const LIVE_DARK: &str = "live-wallpaper-dark";
pub const FOCUS: &str = "wallpaper-focus";
pub const FOCUS_DARK: &str = "wallpaper-focus-dark";
pub const SHUFFLE: &str = "wallpaper-shuffle";
pub const DARK_SCHEDULE: &str = "dark-schedule";
pub const ACCENT: &str = "accent";
pub const ACCENT_COLOR: &str = "accent-color";

pub struct Group {
    pub schema: &'static str,
    pub keys: &'static [&'static str],
}

const BAR: &[&str] = &["shape", "look", "size"];

pub const LOOK: &[Group] = &[
    Group {
        schema: INTERFACE,
        keys: &[
            COLOR_SCHEME,
            "font-name",
            "document-font-name",
            "monospace-font-name",
            "cursor-theme",
        ],
    },
    Group {
        schema: BACKGROUND,
        keys: &[PICTURE, PICTURE_DARK, "picture-options"],
    },
    Group {
        schema: KESTREL,
        keys: &[
            LIVE,
            LIVE_DARK,
            FOCUS,
            FOCUS_DARK,
            SHUFFLE,
            "wallpaper-shuffle-every",
            DARK_SCHEDULE,
            "dark-schedule-from",
            "dark-schedule-to",
            ACCENT,
            ACCENT_COLOR,
            "pure-black",
            "rounded-window-corners",
            "taskbar-arrangement",
            "gust-look",
            "app-icon-style",
            "app-icon-tint",
            "theme-apps",
            "lock-screen-material",
            "lock-screen-clock",
            "lock-screen-clock-place",
            "lock-screen-clock-color",
            "lock-screen-clock-size",
            "lock-screen-date",
            "lock-screen-widgets-place",
            "lock-screen-sign-in-place",
            "lock-screen-transition",
        ],
    },
    Group {
        schema: "com.lantharos.luft.taskbar.bottom",
        keys: BAR,
    },
    Group {
        schema: "com.lantharos.luft.taskbar.left",
        keys: BAR,
    },
    Group {
        schema: "com.lantharos.luft.taskbar.top",
        keys: BAR,
    },
    Group {
        schema: "com.lantharos.luft.taskbar.right",
        keys: BAR,
    },
    Group {
        schema: GLASS,
        keys: &["material", "blurs", "rina-frost", "rina-window-frost"],
    },
    Group {
        schema: DESKTOP,
        keys: &["icons", "arrangement", "sort", "size"],
    },
];

#[derive(Clone, Copy, PartialEq)]
pub enum Kind {
    Uri,
    Path,
}

pub struct FileKey {
    pub schema: &'static str,
    pub key: &'static str,
    pub kind: Kind,
}

pub const FILES: &[FileKey] = &[
    FileKey {
        schema: KESTREL,
        key: SHUFFLE,
        kind: Kind::Path,
    },
    FileKey {
        schema: BACKGROUND,
        key: PICTURE,
        kind: Kind::Uri,
    },
    FileKey {
        schema: BACKGROUND,
        key: PICTURE_DARK,
        kind: Kind::Uri,
    },
    FileKey {
        schema: KESTREL,
        key: LIVE,
        kind: Kind::Uri,
    },
    FileKey {
        schema: KESTREL,
        key: LIVE_DARK,
        kind: Kind::Uri,
    },
];

pub const SHUFFLED: &[(&str, &str)] = &[
    (BACKGROUND, PICTURE),
    (BACKGROUND, PICTURE_DARK),
    (KESTREL, LIVE),
    (KESTREL, LIVE_DARK),
    (KESTREL, FOCUS),
    (KESTREL, FOCUS_DARK),
];

pub type Key = (&'static str, &'static str);

const STILLS: &[(&str, &str)] = &[(LIVE, PICTURE), (LIVE_DARK, PICTURE_DARK)];

pub fn stills_of_live(values: &Values) -> Vec<Key> {
    let kestrel = values.get(KESTREL);
    STILLS
        .iter()
        .filter(|(live, _)| {
            kestrel
                .and_then(|kestrel| kestrel.get(*live))
                .and_then(Value::as_str)
                .is_some_and(|uri| !uri.is_empty())
        })
        .map(|(_, picture)| (BACKGROUND, *picture))
        .collect()
}
