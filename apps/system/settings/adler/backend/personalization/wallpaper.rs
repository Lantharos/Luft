use std::cell::Cell;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

use adler::{App, Builder, FileDialog, State, Topic, Type, blocking, command, commands, topics};
use gio::glib::Variant;
use gio::prelude::*;
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use settings_lib::L10N;
use settings_lib::wallpaper::{focus, focus::Focus, library, library::Library, thumbnail};
use tokio::sync::Semaphore;

use super::super::folders::Followed;
use super::super::{following, outside, unless_managed};

const LUFT: &str = "com.lantharos.luft";
/// The parts of wallpapers the person chose to see.
const CHOSEN: &str = "wallpaper-focus-chosen";

/// The wallpapers there are.
static WALLPAPERS: Topic<Option<Library>> = Topic::new("wallpapers");
/// As many pictures as are made smaller at once.
static MAKING: Semaphore = Semaphore::const_new(3);

/// When a wallpaper shows.
#[derive(Deserialize, Type, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
enum WallpaperSide {
    Both,
    Light,
    Dark,
}

#[derive(Serialize, Type)]
struct Thumbnail {
    path: PathBuf,
    width: u32,
    height: u32,
}

/// The keys of the wallpaper for a light or a dark desktop.
struct Keys {
    side: WallpaperSide,
    picture: &'static str,
    video: &'static str,
    focus: &'static str,
}

const KEYS: [Keys; 2] = [
    Keys {
        side: WallpaperSide::Light,
        picture: "picture-uri",
        video: "live-wallpaper",
        focus: "wallpaper-focus",
    },
    Keys {
        side: WallpaperSide::Dark,
        picture: "picture-uri-dark",
        video: "live-wallpaper-dark",
        focus: "wallpaper-focus-dark",
    },
];

impl WallpaperSide {
    fn keys(self) -> impl Iterator<Item = &'static Keys> {
        KEYS.iter()
            .filter(move |keys| self == Self::Both || self == keys.side)
    }
}

pub async fn follow(app: &App) {
    following(app, &WALLPAPERS, async {
        let folders = Followed::new(vec![luft_app::folders::wallpapers()], 1);
        loop {
            app.send(&WALLPAPERS, &Some(blocking(library::list).await?));
            folders.changed().await;
        }
    })
    .await;
}

pub fn uri(path: &Path) -> String {
    gio::File::for_path(path).uri().into()
}

fn chosen(luft: &gio::Settings) -> HashMap<String, (f64, f64)> {
    luft.get(CHOSEN)
}

fn write(writes: &[(&gio::Settings, &str, Variant)]) -> Result<(), String> {
    if let Some((_, key, _)) = writes
        .iter()
        .find(|(settings, key, _)| !settings.is_writable(key))
    {
        return Err(format!("{key} can’t be changed"));
    }
    writes.iter().try_for_each(|(settings, key, value)| {
        settings
            .set_value(key, value)
            .map_err(|error| error.to_string())
    })
}

fn allowed() -> Result<(), String> {
    unless_managed(luft_policy::Policy::load().appearance.wallpaper.is_some())
}

/// Counts the choices, since finding the best part of a picture can take longer than making another.
#[derive(Default)]
struct Choices(Cell<u32>);

/// Uses a picture or a video, showing the part the person chose before or the most interesting one.
#[command]
async fn use_wallpaper(
    choices: State<Choices>,
    path: PathBuf,
    side: WallpaperSide,
) -> Result<(), String> {
    allowed()?;
    let choice = choices.0.get() + 1;
    choices.0.set(choice);
    let luft = gio::Settings::new(LUFT);
    let uri = uri(&path);
    let video = library::is_video(&path);
    let focus = match chosen(&luft).get(&uri) {
        Some(&focus) => Focus::from(focus),
        None => blocking(move || focus::of(&path)).await,
    };
    if choices.0.get() != choice {
        return Ok(());
    }
    let background = gio::Settings::new("org.gnome.desktop.background");
    let mut writes = vec![(&luft, "wallpaper-shuffle", "".to_variant())];
    for keys in side.keys() {
        if !video {
            writes.push((&background, keys.picture, uri.to_variant()));
        }
        let playing = if video { uri.as_str() } else { "" };
        writes.push((&luft, keys.video, playing.to_variant()));
        writes.push((&luft, keys.focus, <(f64, f64)>::from(focus).to_variant()));
    }
    write(&writes)
}

/// Shows another part of a wallpaper, wherever it’s in use.
#[command]
fn move_wallpaper(path: PathBuf, side: WallpaperSide, x: f64, y: f64) -> Result<(), String> {
    allowed()?;
    let luft = gio::Settings::new(LUFT);
    let background = gio::Settings::new("org.gnome.desktop.background");
    let uri = uri(&path);
    let focus = <(f64, f64)>::from(Focus::from((x, y)));
    let mut saved = chosen(&luft);
    saved.insert(uri.clone(), focus);
    let mut writes = vec![(&luft, CHOSEN, saved.to_variant())];
    for keys in side.keys() {
        let playing = luft.string(keys.video);
        let shown = if playing.is_empty() {
            background.string(keys.picture)
        } else {
            playing
        };
        if shown == uri {
            writes.push((&luft, keys.focus, focus.to_variant()));
        }
    }
    write(&writes)
}

/// A small picture of a wallpaper.
#[command]
async fn wallpaper_thumbnail(path: PathBuf) -> Result<Thumbnail, String> {
    let _making = MAKING.acquire().await;
    blocking(move || {
        if !library::is_wallpaper(&path) {
            return Err(format!("{} isn’t a wallpaper", path.display()));
        }
        let path = thumbnail::preview(&path)?;
        let (width, height) = image::image_dimensions(&path).map_err(|error| error.to_string())?;
        Ok(Thumbnail {
            path,
            width,
            height,
        })
    })
    .await
}

/// Lets the person pick a wallpaper from anywhere on the computer.
#[command]
async fn pick_wallpaper(app: App) -> adler::Result<Option<PathBuf>> {
    let title = t!(L10N, "desktop-wallpaper-pick");
    let dialog = FileDialog::new()
        .filter(&title, library::extensions())
        .title(title);
    app.choose_file(dialog).await
}

/// Lets the person pick pictures to copy to the wallpapers.
#[command]
async fn add_wallpapers(app: App) -> adler::Result {
    let dialog = FileDialog::new()
        .title(t!(L10N, "desktop-wallpaper-add-title"))
        .filter(
            t!(L10N, "desktop-wallpaper-add-filter"),
            library::extensions(),
        );
    if let Some(files) = app.choose_files(dialog).await? {
        blocking(move || library::add(&files)).await?;
    }
    Ok(())
}

#[command]
async fn open_wallpapers(app: App) -> Result<(), String> {
    library::open_folder(app.activation_token().await.as_deref())
}

pub fn wallpaper(app: Builder) -> Builder {
    app.commands(commands![
        use_wallpaper,
        move_wallpaper,
        wallpaper_thumbnail
    ])
    .commands(outside(commands![
        pick_wallpaper,
        add_wallpapers,
        open_wallpapers
    ]))
    .topics(topics![WALLPAPERS])
    .setup(|app| {
        app.manage(Choices::default());
        Ok(())
    })
}
