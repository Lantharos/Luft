use super::decode;
use crate::Sender;
use gio::prelude::*;
use luft_app::Empty;
use pangocairo::pango::FontDescription;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::{cursors, fonts};

const INTERFACE: &str = "org.gnome.desktop.interface";

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tokio::task::spawn_blocking(f)
        .await
        .map_err(|e| e.to_string())?
}

fn current_fonts(out: &Sender) {
    let settings = gio::Settings::new(INTERFACE);
    let family = |key: &str| {
        FontDescription::from_string(&settings.string(key))
            .family()
            .map(|s| s.to_string())
    };
    out.send(
        "settings.fonts.current",
        &json!({
            "interface": family("font-name"),
            "monospace": family("monospace-font-name")
        }),
    );
}

pub async fn fonts(out: &Sender) -> Result<(), String> {
    current_fonts(out);
    let families = blocking(|| fonts::list(Empty {})).await?;
    out.send("settings.fonts", &families);
    Ok(())
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum FontCommand {
    Open(fonts::Open),
    Remove(fonts::Remove),
    Use(fonts::Use),
    Reset(fonts::Reset),
}

pub async fn font_command(command: Value, out: &Sender) -> Result<Value, String> {
    let command = decode(command)?;
    let removed = matches!(command, FontCommand::Remove(_));
    blocking(move || match command {
        FontCommand::Open(input) => fonts::open(input),
        FontCommand::Remove(input) => fonts::remove(input),
        FontCommand::Use(input) => fonts::use_family(input),
        FontCommand::Reset(input) => fonts::reset(input),
    })
    .await?;
    if removed {
        fonts(out).await?;
    } else {
        current_fonts(out);
    }
    Ok(Value::Null)
}

pub async fn cursors(out: &Sender) -> Result<(), String> {
    let themes = blocking(|| Ok(cursors::list())).await?;
    out.send("settings.cursors", &themes);
    Ok(())
}

#[derive(Deserialize)]
struct Install {
    id: u64,
    file: u32,
}

pub async fn cursor_command(command: Value, out: &Sender) -> Result<Value, String> {
    if command["op"] == "thumbnail" {
        static LIMIT: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(4);
        let permit = LIMIT.acquire().await.unwrap();
        return blocking(move || {
            let _permit = permit;
            thumbnail(&decode::<String>(command["data"].clone())?)
        })
        .await;
    }
    let sender = out.clone();
    let (value, reload) = blocking(move || {
        let data = command["data"].clone();
        match command["op"].as_str() {
            Some("preview") => return Ok((json!(cursors::preview(decode(data)?)?), false)),
            Some("folder") => cursors::open_folder(decode(data)?)?,
            Some("online") => cursors::open_page(decode(data)?)?,
            Some("browse") => return Ok((json!(cursors::browse(decode(data)?)?), false)),
            Some("remove") => {
                let name: String = decode(data)?;
                cursors::remove(&name)?;
                let settings = gio::Settings::new(INTERFACE);
                if settings.string("cursor-theme") == name {
                    settings.reset("cursor-theme");
                    gio::Settings::sync();
                }
                return Ok((Value::Null, true));
            }
            Some("install") => {
                let Install { id, file } = decode(data)?;
                let names = cursors::install_theme(id, file, &|progress| {
                    sender.send("settings.cursorProgress", &(id, progress));
                })?;
                return Ok((json!(names), true));
            }
            _ => return Err(String::new()),
        }
        Ok((Value::Null, false))
    })
    .await?;
    if reload {
        cursors(out).await?;
    }
    Ok(value)
}

fn thumbnail(url: &str) -> Result<Value, String> {
    use std::hash::{DefaultHasher, Hash, Hasher};
    use std::io::Write;
    use std::time::Duration;

    if !url.starts_with("https://images.pling.com/cache/") {
        return Err(String::new());
    }
    let dir = gio::glib::user_cache_dir().join("com.lantharos.settings/cursors/store");
    let mut key = DefaultHasher::new();
    url.hash(&mut key);
    let path = dir.join(format!("{:016x}.image", key.finish()));
    let cached = path
        .metadata()
        .and_then(|m| m.modified())
        .ok()
        .and_then(|at| at.elapsed().ok())
        .is_some_and(|age| age < Duration::from_secs(604800));
    if !cached {
        let bytes = luft_software::http::bytes(url)?;
        let failed = |error: std::io::Error| error.to_string();
        std::fs::create_dir_all(&dir).map_err(failed)?;
        let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(failed)?;
        tmp.write_all(&bytes).map_err(failed)?;
        tmp.persist(&path).map_err(|e| e.to_string())?;
    }
    Ok(json!(path))
}
