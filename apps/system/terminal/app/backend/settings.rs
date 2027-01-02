use adler::{State, Topic, command};
use serde::{Deserialize, Serialize};

use super::terminals::Terminals;

/// What the person set for every terminal.
pub static SETTINGS: Topic<Settings> = Topic::new("settings").from_setup();

#[adler::data]
#[derive(Clone, Copy)]
pub enum CursorStyle {
    Block,
    Bar,
    Underline,
}

#[adler::data]
#[derive(Clone, Copy)]
pub enum SchemePreference {
    System,
    Dark,
    Light,
}

#[adler::data]
#[derive(Clone, Copy)]
pub enum TabPlace {
    Top,
    Side,
}

#[derive(Serialize, Deserialize, adler::Type)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub font_size: u32,
    pub scrollback: u32,
    pub cursor_style: CursorStyle,
    pub cursor_blink: bool,
    /// How much of the desktop shows behind the text, from 0 to 1.
    pub see_through: f32,
    pub scheme: SchemePreference,
    pub tabs: TabPlace,
    pub shell: Option<String>,
    pub copy_on_select: bool,
    pub clipboard_reads: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            font_size: 13,
            scrollback: 10_000,
            cursor_style: CursorStyle::Block,
            cursor_blink: true,
            see_through: 0.0,
            scheme: SchemePreference::System,
            tabs: TabPlace::Top,
            shell: None,
            copy_on_select: false,
            clipboard_reads: false,
        }
    }
}

const FILE: &str = "terminal/settings.json";

impl Settings {
    pub fn load() -> Self {
        luft_app::settings::load(FILE).unwrap_or_default()
    }

    pub fn save(&self) -> Result<(), String> {
        luft_app::settings::save(FILE, self)
    }
}

#[command]
pub fn change_settings(terminals: State<Terminals>, settings: Settings) -> Result<(), String> {
    terminals.change(settings)
}
