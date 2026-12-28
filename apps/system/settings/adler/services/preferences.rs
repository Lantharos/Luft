use crate::Sender;
use gio::{glib, prelude::*};
use serde_json::{Value, json};
use std::fs;

pub fn layouts(out: &Sender) {
    let locale = luft_i18n::negotiate(&luft_i18n::requested());
    let names = luft_i18n::SystemCatalog::load(&["xkeyboard-config-2", "xkeyboard-config"], locale);
    let data = fs::read_to_string("/usr/share/X11/xkb/rules/evdev.lst").unwrap_or_default();
    let mut section = "";
    let mut choices = Vec::new();
    for line in data.lines() {
        if let Some(heading) = line.strip_prefix('!') {
            section = heading.trim();
            continue;
        }
        let Some((key, description)) = line.trim().split_once(char::is_whitespace) else {
            continue;
        };
        let description = description.trim();
        let (id, name) = match section {
            "layout" if key != "custom" => (key.to_owned(), description),
            "variant" => {
                let Some((base, name)) = description.split_once(": ") else {
                    continue;
                };
                (format!("{base}+{key}"), name)
            }
            _ => continue,
        };
        choices.push(json!({"id":id,"label":names.translate(name)}));
    }
    out.send("settings.layouts", &choices);
}

const ACCOUNTS: &str = "org.freedesktop.Accounts";
const USER: &str = "org.freedesktop.Accounts.User";

pub fn account(out: Sender, method: &'static str, input: &str) {
    let Ok(input) = serde_json::from_str::<String>(input) else {
        return;
    };
    if input.trim().is_empty() || input.contains('\0') || super::system::preview() {
        return;
    }
    if method == "SetLanguage" && luft_policy::Policy::load().region.language.is_some() {
        return;
    }
    glib::spawn_future_local(async move {
        let success = update_user(method, &input).await.is_some();
        if success {
            out.send(
                if method == "SetLanguage" {
                    "settings.language"
                } else {
                    "settings.name"
                },
                &input,
            );
        }
        out.send("settings.error", &!success);
    });
}

async fn update_user(method: &str, input: &str) -> Option<()> {
    let connection = gio::bus_get_future(gio::BusType::System).await.ok()?;
    let user = glib::user_name();
    let path = connection
        .call_future(
            Some(ACCOUNTS),
            "/org/freedesktop/Accounts",
            ACCOUNTS,
            "FindUserByName",
            Some(&(user.to_str()?,).to_variant()),
            None,
            gio::DBusCallFlags::NONE,
            5000,
        )
        .await
        .ok()?
        .child_value(0);
    connection
        .call_future(
            Some(ACCOUNTS),
            path.str()?,
            USER,
            method,
            Some(&(input,).to_variant()),
            None,
            gio::DBusCallFlags::ALLOW_INTERACTIVE_AUTHORIZATION,
            60000,
        )
        .await
        .ok()?;
    Some(())
}

const TYPES: &[(&str, &[&str])] = &[
    (
        "browser",
        &[
            "x-scheme-handler/http",
            "x-scheme-handler/https",
            "text/html",
            "application/xhtml+xml",
        ],
    ),
    ("email", &["x-scheme-handler/mailto"]),
    ("calendar", &["text/calendar"]),
    (
        "music",
        &[
            "audio/mpeg",
            "audio/flac",
            "audio/x-flac",
            "audio/ogg",
            "audio/x-vorbis+ogg",
            "audio/x-opus+ogg",
            "audio/opus",
            "audio/wav",
            "audio/x-wav",
            "audio/mp4",
            "audio/x-m4a",
            "audio/aac",
        ],
    ),
    (
        "videos",
        &[
            "video/mp4",
            "video/x-matroska",
            "video/webm",
            "video/quicktime",
            "video/x-msvideo",
            "video/mpeg",
            "video/ogg",
        ],
    ),
    (
        "photos",
        &[
            "image/jpeg",
            "image/png",
            "image/gif",
            "image/webp",
            "image/avif",
            "image/jxl",
            "image/heif",
            "image/bmp",
            "image/tiff",
        ],
    ),
    ("text-editor", &["text/plain"]),
    ("files", &["inode/directory"]),
    (
        "archives",
        &[
            "application/zip",
            "application/x-7z-compressed",
            "application/vnd.rar",
            "application/x-tar",
            "application/x-compressed-tar",
            "application/x-bzip2-compressed-tar",
            "application/x-xz-compressed-tar",
            "application/x-zstd-compressed-tar",
            "application/gzip",
            "application/x-bzip2",
            "application/x-xz",
            "application/zstd",
        ],
    ),
];

pub fn defaults(out: &Sender) {
    let mut handlers = Vec::new();
    for &(category, types) in TYPES {
        let active = gio::AppInfo::default_for_type(types[0], false).and_then(|app| app.id());
        let apps: Vec<_> = gio::AppInfo::all_for_type(types[0])
            .into_iter()
            .filter_map(|app| {
                Some(json!({"id":app.id()?.as_str(),"label":app.display_name().as_str()}))
            })
            .collect();
        if !apps.is_empty() {
            handlers.push(json!({"key":category,"current":active.as_deref(),"options":apps}));
        }
    }
    out.send("settings.defaults", &handlers);
}

pub fn set_default(out: &Sender, input: &str) -> Option<()> {
    if super::system::preview() {
        return None;
    }
    let request: Value = serde_json::from_str(input).ok()?;
    let (_, types) = TYPES.iter().find(|(key, _)| request["key"] == *key)?;
    let target = request["id"].as_str()?;
    let app = gio::AppInfo::all_for_type(types[0])
        .into_iter()
        .find(|app| app.id().as_deref() == Some(target))?;
    for kind in *types {
        app.set_as_default_for_type(kind).ok()?;
    }
    defaults(out);
    Some(())
}
