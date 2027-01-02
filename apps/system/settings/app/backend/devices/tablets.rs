use adler::{App, Builder, Topic, Type, command, commands, topics};
use futures_util::StreamExt;
use gio::prelude::*;
use serde::Serialize;
use settings_lib::pen::{self, PenKind};

use super::super::changes::Changes;

/// The tablets without a screen.
static TABLETS: Topic<[Tablet]> = Topic::new("tablets");

#[derive(Serialize, Type)]
struct Tablet {
    id: String,
    name: String,
    /// The key of the display it draws on, which none has when it draws on all of them.
    display: String,
    /// Whether it keeps the shape of what it draws on.
    proportions: bool,
}

fn settings(tablet: &str) -> gio::Settings {
    gio::Settings::with_path(
        "org.gnome.desktop.peripherals.tablet",
        &format!("/org/gnome/desktop/peripherals/tablets/{tablet}/"),
    )
}

pub async fn follow(app: &App) {
    let Ok(mut devices) = pen::changes().await else {
        return;
    };
    loop {
        let changes = Changes::default();
        let tablets: Vec<_> = pen::read()
            .await
            .unwrap_or_default()
            .into_iter()
            .filter(|pen| {
                pen.kind == PenKind::Tablet && !pen.id.is_empty() && !pen.id.contains('/')
            })
            .map(|pen| {
                let settings = settings(&pen.id);
                changes.follow(&settings);
                (pen, settings)
            })
            .collect();
        loop {
            let shown: Vec<_> = tablets
                .iter()
                .map(|(pen, settings)| Tablet {
                    id: pen.id.clone(),
                    name: pen.name.clone(),
                    display: settings.get::<Vec<String>>("output").join(":"),
                    proportions: settings.boolean("keep-aspect"),
                })
                .collect();
            app.send(&TABLETS, &shown);
            tokio::select! {
                () = changes.next() => {}
                device = devices.next() => match device {
                    Some(()) => break,
                    None => return,
                },
            }
        }
    }
}

/// Has a tablet draw on the display with a key, or on all of them without one.
#[command]
fn set_tablet_display(tablet: String, display: Option<String>) -> Result<(), String> {
    let display = display.unwrap_or_else(|| "::".to_owned());
    let output: Vec<_> = display.splitn(3, ':').collect();
    settings(&tablet)
        .set("output", output)
        .map_err(|error| error.to_string())
}

#[command]
fn set_tablet_proportions(tablet: String, keep: bool) -> Result<(), String> {
    settings(&tablet)
        .set_boolean("keep-aspect", keep)
        .map_err(|error| error.to_string())
}

pub fn tablets(app: Builder) -> Builder {
    app.commands(commands![set_tablet_display, set_tablet_proportions])
        .topics(topics![TABLETS])
}
