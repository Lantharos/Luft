//! What terminals look like, which follows the wallpaper, the desktop's style and the settings.

use std::collections::HashMap;
use std::sync::Arc;

use adler::Topic;
use color::{Oklch, OpaqueColor};
use gio::{BusType, DBusProxy, DBusProxyFlags, prelude::*};
use libghostty_vt::terminal::CursorStyle as Shape;
use serde::Serialize;

use super::engine::Look;
use super::engine::colors::{Colors, Rgb};
use super::settings::{CursorStyle, SchemePreference, Settings};

/// What the window is drawn in around the text.
pub static SHADES: Topic<Shades> = Topic::new("shades").from_setup();

/// The picture on the desktop.
pub static WALLPAPER: Topic<Wallpaper> = Topic::new("wallpaper").from_setup();

const APPEARANCE: &str = "com.lantharos.Roof.Appearance";
const APPEARANCE_PATH: &str = "/com/lantharos/Roof/Appearance";
const BACKGROUND: &str = "org.gnome.desktop.background";
const STYLE: &str = "color-scheme";

/// The colours of the desktop, and whoever wants to know when they change.
pub struct Desktop {
    style: gio::Settings,
    wallpaper: Option<DBusProxy>,
}

impl Desktop {
    pub fn new() -> Self {
        let wallpaper = DBusProxy::for_bus_sync(
            BusType::Session,
            DBusProxyFlags::DO_NOT_AUTO_START,
            None,
            APPEARANCE,
            APPEARANCE_PATH,
            APPEARANCE,
            gio::Cancellable::NONE,
        );
        Self {
            style: gio::Settings::new("org.gnome.desktop.interface"),
            wallpaper: wallpaper.ok(),
        }
    }

    pub fn on_change(&self, changed: impl Fn() + Clone + 'static) {
        let restyled = changed.clone();
        self.style
            .connect_changed(Some(STYLE), move |_, _| restyled());
        if let Some(wallpaper) = &self.wallpaper {
            wallpaper.connect_local("g-properties-changed", false, move |_| {
                changed();
                None
            });
        }
    }

    fn colors(&self, scheme: SchemePreference) -> Colors {
        let dark = match scheme {
            SchemePreference::System => self.style.string(STYLE) == "prefer-dark",
            SchemePreference::Dark => true,
            SchemePreference::Light => false,
        };
        let style = if dark { "Dark" } else { "Light" };
        let mut colors = self.following(&format!("{style}TerminalColors"));
        if let Some(surface) = surface(&self.following(&format!("{style}Colors")), dark) {
            colors.insert("background".to_owned(), surface.clone());
        }
        Colors::new(dark, &colors)
    }

    /// What Roof made of the wallpaper.
    fn following(&self, property: &str) -> HashMap<String, String> {
        self.wallpaper
            .as_ref()
            .and_then(|proxy| proxy.cached_property(property))
            .and_then(|colors| colors.get())
            .unwrap_or_default()
    }

    pub fn look(&self, settings: &Settings) -> Arc<Look> {
        Arc::new(Look {
            colors: self.colors(settings.scheme),
            cursor: match settings.cursor_style {
                CursorStyle::Block => Shape::Block,
                CursorStyle::Bar => Shape::Bar,
                CursorStyle::Underline => Shape::Underline,
            },
            blinks: settings.cursor_blink,
            history: settings.scrollback as usize,
            copies_selection: settings.copy_on_select,
            clipboard_reads: settings.clipboard_reads,
        })
    }
}

/// The colour behind an app's content.
fn surface(colors: &HashMap<String, String>, dark: bool) -> Option<&String> {
    let surface = colors.get("surface")?;
    let black = surface.parse::<OpaqueColor<Oklch>>().ok()?.components[0] == 0.0;
    if dark && !black {
        colors.get("surfaceContainer")
    } else {
        Some(surface)
    }
}

/// The picture on the desktop, for each style, to show how much of it terminals let through.
#[derive(Serialize, adler::Type)]
pub struct Wallpaper {
    light: Option<String>,
    dark: Option<String>,
}

impl Wallpaper {
    pub fn current() -> Self {
        let settings = gio::Settings::new(BACKGROUND);
        let picture = |key: &str| {
            let path = gio::File::for_uri(&settings.string(key)).path()?;
            path.into_os_string().into_string().ok()
        };
        Self {
            light: picture("picture-uri"),
            dark: picture("picture-uri-dark"),
        }
    }
}

/// The colours around the text, for the window to draw in.
#[derive(Serialize, adler::Type)]
pub struct Shades {
    dark: bool,
    background: String,
    foreground: String,
    cursor: String,
    ansi: [String; 16],
}

impl From<&Colors> for Shades {
    fn from(colors: &Colors) -> Self {
        let hex = |[red, green, blue]: Rgb| format!("#{red:02x}{green:02x}{blue:02x}");
        Self {
            dark: colors.dark,
            background: hex(colors.background),
            foreground: hex(colors.foreground),
            cursor: hex(colors.cursor),
            ansi: colors.ansi.map(hex),
        }
    }
}
