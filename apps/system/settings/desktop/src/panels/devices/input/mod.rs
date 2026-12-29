pub mod dictation;
pub mod layouts;
pub mod methods;
mod names;
pub mod shortcuts;

use std::collections::HashMap;

use gio::prelude::*;
use luft_app::{Commands, Empty, Events, launch};
use luft_i18n::t;
use sabine::SabineWindow;
use serde::Deserialize;
use specta::Type;

use crate::L10N;

const KEYBOARDS: &str = "com.lantharos.keyboards.desktop";

#[derive(Deserialize, Type)]
struct Apps {
    ids: Vec<String>,
}

#[derive(Deserialize, Type)]
struct Link {
    link: String,
    token: Option<String>,
}

fn open_keyboards(Link { link, token }: Link) -> Result<(), String> {
    let app = gio_unix::DesktopAppInfo::new(KEYBOARDS)
        .ok_or_else(|| t!(L10N, "desktop-keyboards-missing"))?;
    launch::start(app.upcast_ref(), &[link.as_str()], token.as_deref())
        .map_err(|error| error.to_string())
}

fn app_names(Apps { ids }: Apps) -> Result<HashMap<String, String>, String> {
    Ok(ids
        .into_iter()
        .filter_map(|id| {
            let info = gio_unix::DesktopAppInfo::new(&format!("{id}.desktop"))?;
            Some((id, info.name().to_string()))
        })
        .collect())
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    dictation::register(window, events)
        .command("keyboard_layouts", |Empty {}| Ok(layouts::all()))
        .command_async("keyboard_input_methods", |Empty {}| methods::all())
        .command("keyboards_installed", |Empty {}| {
            Ok(gio_unix::DesktopAppInfo::new(KEYBOARDS).is_some())
        })
        .command("open_keyboards", open_keyboards)
        .command("keyboard_shortcuts", |Empty {}| Ok(shortcuts::all()))
        .command("keyboard_app_names", app_names)
}
