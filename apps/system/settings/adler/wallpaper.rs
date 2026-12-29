use crate::Sender;
use gio::{glib, prelude::*};
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::wallpaper::{self, focus::Focus, library, thumbnail};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub(super) struct Gallery(glib::JoinHandle<()>);

impl Gallery {
    pub fn watch(out: Sender) -> Self {
        Self(glib::spawn_future_local(observe(out)))
    }
}

impl Drop for Gallery {
    fn drop(&mut self) {
        self.0.abort();
    }
}

async fn observe(out: Sender) {
    let managed = luft_policy::Policy::load().appearance.wallpaper.is_some();
    let (notify, changed) = async_channel::bounded(1);
    loop {
        let Ok(Ok(collection)) = gio::spawn_blocking(library::list).await else {
            out.send("wallpapers", &Value::Null);
            return;
        };
        let folder = Path::new(&collection.folder);
        let nearest = folder.ancestors().find(|p| p.is_dir());
        let _monitors: Vec<_> = nearest
            .into_iter()
            .chain(collection.groups.iter().map(|g| Path::new(&g.path)))
            .filter_map(|dir| {
                let monitor = gio::File::for_path(dir)
                    .monitor_directory(gio::FileMonitorFlags::NONE, gio::Cancellable::NONE)
                    .ok()?;
                let notify = notify.clone();
                monitor.connect_changed(move |_, _, _, _| {
                    let _ = notify.try_send(());
                });
                Some(monitor)
            })
            .collect();
        out.send("wallpapers", &(managed, collection));
        if changed.recv().await.is_err() {
            return;
        }
        glib::timeout_future(std::time::Duration::from_millis(150)).await;
        let _ = changed.try_recv();
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Mode {
    Both,
    Light,
    Dark,
}

#[derive(Deserialize)]
struct Choice {
    path: PathBuf,
    mode: Mode,
    position: Focus,
    reposition: bool,
}

type Positions = HashMap<String, (f64, f64)>;

pub(super) fn choose(luft: &gio::Settings, background: &gio::Settings, json: &str) -> Option<()> {
    let Choice {
        path,
        mode,
        position,
        reposition,
    } = serde_json::from_str(json).ok()?;
    if !path.is_absolute() || luft_policy::Policy::load().appearance.wallpaper.is_some() {
        return None;
    }
    let live = library::is_video(&path);
    let uri = gio::File::for_path(&path).uri();
    let mut writes = Vec::new();
    if reposition {
        let mut saved: Positions = luft.get("wallpaper-focus-chosen");
        saved.insert(uri.to_string(), position.into());
        writes.push((luft, "wallpaper-focus-chosen", saved.to_variant()));
    } else {
        writes.push((luft, "wallpaper-shuffle", "".to_variant()));
    }
    for (dark, picture, video, focus) in [
        (false, "picture-uri", "live-wallpaper", "wallpaper-focus"),
        (
            true,
            "picture-uri-dark",
            "live-wallpaper-dark",
            "wallpaper-focus-dark",
        ),
    ] {
        if matches!((&mode, dark), (Mode::Light, true) | (Mode::Dark, false)) {
            continue;
        }
        if reposition {
            let playing = luft.string(video);
            let active = if playing.is_empty() {
                background.string(picture)
            } else {
                playing
            };
            if active != uri {
                continue;
            }
        } else {
            if !live {
                writes.push((background, picture, uri.to_variant()));
            }
            writes.push((
                luft,
                video,
                if live {
                    uri.to_variant()
                } else {
                    "".to_variant()
                },
            ));
        }
        writes.push((luft, focus, <(f64, f64)>::from(position).to_variant()));
    }
    if writes
        .iter()
        .any(|(settings, key, _)| !settings.is_writable(key))
    {
        return None;
    }
    for (settings, key, value) in writes {
        settings.set_value(key, &value).ok()?;
    }
    Some(())
}

fn position(path: &Path) -> Focus {
    let settings = gio::Settings::new("com.lantharos.luft");
    let saved: Positions = settings.get("wallpaper-focus-chosen");
    let uri = gio::File::for_path(path).uri();
    saved
        .get(uri.as_str())
        .copied()
        .map(Focus::from)
        .unwrap_or_else(|| wallpaper::focus::of(path))
}

pub(super) async fn run(command: Value) -> Result<Value, String> {
    let op = command["op"].as_str().unwrap_or_default();
    match op {
        "add" => wallpaper::add_wallpapers(luft_app::Empty {})
            .await
            .map(|_| Value::Null),
        "folder" => library::open_folder(None).map(|_| Value::Null),
        "fromWallpaper" => settings_lib::themes::run(command).await,
        "choose" => {
            let selection = wallpaper::choose::select(wallpaper::choose::Choice::WALLPAPER).await?;
            let Some(picture) = selection else {
                return Ok(Value::Null);
            };
            Ok(json!(gio::File::for_uri(&picture.uri).path()))
        }
        "preview" | "position" => {
            let path: PathBuf =
                serde_json::from_value(command["data"].clone()).map_err(|e| e.to_string())?;
            let preview = op == "preview";
            static LIMIT: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(3);
            let permit = LIMIT.acquire().await.unwrap();
            tokio::task::spawn_blocking(move || {
                let _permit = permit;
                if !library::is_wallpaper(&path) {
                    return Err(String::new());
                }
                if !preview {
                    return Ok(json!(position(&path)));
                }
                let src = thumbnail::preview(&path)?;
                let (w, h) = image::image_dimensions(&src).map_err(|e| e.to_string())?;
                Ok(json!((src, w, h)))
            })
            .await
            .map_err(|e| e.to_string())?
        }
        _ => Err(String::new()),
    }
}
