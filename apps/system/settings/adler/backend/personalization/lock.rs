use std::cell::RefCell;

use adler::{App, Builder, FileDialog, State, Type, blocking, command, commands};
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use settings_lib::L10N;
use settings_lib::wallpaper::library;
use tokio::task::AbortHandle;

use super::super::outside;
use super::super::settings::words::LockMaterial;
use super::glass::Picture;
use super::wallpaper::uri;

/// What the lock screen looks like.
const SCREEN: &str = "lock-screen";
const SCREEN_SIZE: (u32, u32) = (448, 252);
/// What it looks like behind every material.
const SAMPLE_SIZE: (u32, u32) = (224, 126);

/// Pictures that are still being drawn, which newer ones take the place of.
#[derive(Default)]
struct Drawing {
    screen: RefCell<Option<AbortHandle>>,
    samples: RefCell<Option<AbortHandle>>,
}

#[derive(Deserialize, Type)]
struct Glass {
    picture: String,
    material: LockMaterial,
    dark: bool,
}

fn replace(drawing: &RefCell<Option<AbortHandle>>, work: impl Future<Output = ()> + 'static) {
    let work = adler::spawn(work).abort_handle();
    if let Some(before) = drawing.replace(Some(work)) {
        before.abort();
    }
}

fn sample(material: LockMaterial) -> String {
    format!("{SCREEN}-{material}")
}

/// Draws the lock screen’s picture behind its material, or forgets it.
#[command]
fn draw_lock_screen(app: App, drawing: State<Drawing>, glass: Option<Glass>) {
    replace(&drawing.screen, async move {
        let image = match glass {
            Some(Glass {
                picture,
                material,
                dark,
            }) => {
                adler::blocking(move || {
                    let picture = Picture::load(&picture, SCREEN_SIZE)?;
                    Some(picture.behind(material, dark, SCREEN_SIZE))
                })
                .await
            }
            None => None,
        };
        app.frame(SCREEN, image);
    });
}

/// Draws the lock screen’s picture behind each material, or forgets those.
#[command]
fn draw_lock_materials(app: App, drawing: State<Drawing>, picture: Option<String>, dark: bool) {
    replace(&drawing.samples, async move {
        let images = adler::blocking(move || {
            let picture = picture.and_then(|picture| Picture::load(&picture, SAMPLE_SIZE));
            LockMaterial::ALL.map(|material| {
                let image = picture
                    .as_ref()
                    .map(|picture| picture.behind(material, dark, SAMPLE_SIZE));
                (material, image)
            })
        })
        .await;
        for (material, image) in images {
            app.frame(sample(material), image);
        }
    });
}

#[derive(Serialize, Type)]
struct ChosenPicture {
    uri: String,
    /// The first picture, when it’s a folder of them.
    shown: String,
}

/// Lets the person pick a picture for the lock screen.
#[command]
async fn pick_lock_picture(app: App) -> adler::Result<Option<ChosenPicture>> {
    let title = t!(L10N, "desktop-wallpaper-pick");
    let dialog = FileDialog::new()
        .filter(&title, library::IMAGE_EXTENSIONS)
        .title(title);
    let picture = app.choose_file(dialog).await?;
    Ok(picture.map(|path| ChosenPicture {
        uri: uri(&path),
        shown: String::new(),
    }))
}

/// Lets the person pick a folder of pictures for the lock screen.
#[command]
async fn pick_lock_folder(app: App) -> adler::Result<Option<ChosenPicture>> {
    let dialog = FileDialog::new().title(t!(L10N, "desktop-wallpaper-pick-folder"));
    let Some(folder) = app.choose_folder(dialog).await? else {
        return Ok(None);
    };
    let pictures = format!("{}/", uri(&folder));
    let first = blocking(move || library::first_picture(&folder)).await?;
    Ok(Some(ChosenPicture {
        uri: pictures,
        shown: uri(&first),
    }))
}

pub fn lock(app: Builder) -> Builder {
    app.commands(commands![draw_lock_screen, draw_lock_materials])
        .commands(outside(commands![pick_lock_picture, pick_lock_folder]))
        .setup(|app| {
            app.manage(Drawing::default());
            Ok(())
        })
}
