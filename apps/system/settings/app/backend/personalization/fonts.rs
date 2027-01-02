use adler::{App, Builder, Topic, Type, blocking, command, commands, topics};
use gio::prelude::*;
use pangocairo::pango::FontDescription;
use serde::Serialize;
use settings_lib::fonts::{self, FontFamily, Role};

use super::super::folders::Followed;
use super::super::{following, outside};

/// The fonts there are.
static FONTS: Topic<Option<Vec<FontFamily>>> = Topic::new("fonts");
/// The fonts in use.
static CHOSEN_FONTS: Topic<ChosenFonts> = Topic::new("chosen-fonts");

#[derive(Serialize, Type)]
struct ChosenFonts {
    interface: Option<String>,
    monospace: Option<String>,
}

fn chosen() -> ChosenFonts {
    let settings = gio::Settings::new("org.gnome.desktop.interface");
    let family = |key: &str| {
        FontDescription::from_string(&settings.string(key))
            .family()
            .map(Into::into)
    };
    ChosenFonts {
        interface: family("font-name"),
        monospace: family("monospace-font-name"),
    }
}

pub async fn follow(app: &App) {
    following(app, &FONTS, async {
        let folders = Followed::new(luft_app::fonts::user_folders(), 4);
        loop {
            app.send(&CHOSEN_FONTS, &chosen());
            app.send(&FONTS, &Some(blocking(fonts::list).await?));
            folders.changed().await;
        }
    })
    .await;
}

/// Shows a font in the app for fonts.
#[command]
async fn open_font(app: App, file: String) -> Result<(), String> {
    fonts::open(&file, app.activation_token().await.as_deref())
}

#[command]
async fn remove_font(app: App, family: String) -> Result<(), String> {
    blocking(move || fonts::remove(&family)).await?;
    app.send(&FONTS, &Some(blocking(fonts::list).await?));
    Ok(())
}

/// Uses a font for something, or the one Luft comes with when there’s no family.
#[command]
async fn use_font(app: App, role: Role, family: Option<String>) -> Result<(), String> {
    blocking(move || match family {
        Some(family) => fonts::use_family(role, &family),
        None => {
            fonts::reset(role);
            Ok(())
        }
    })
    .await?;
    app.send(&CHOSEN_FONTS, &chosen());
    Ok(())
}

pub fn fonts(app: Builder) -> Builder {
    app.commands(outside(commands![open_font, remove_font, use_font]))
        .topics(topics![FONTS, CHOSEN_FONTS])
}
