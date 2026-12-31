use std::collections::HashMap;

use libghostty_vt::color::{PaletteIndex, Rgb as Shade};

pub type Rgb = [u8; 3];

/// What a terminal is drawn in, for one of the light and dark styles.
#[derive(Clone, Debug, PartialEq)]
pub struct Colors {
    pub dark: bool,
    pub foreground: Rgb,
    pub background: Rgb,
    pub cursor: Rgb,
    pub cursor_text: Rgb,
    pub selection: Rgb,
    pub selected_text: Rgb,
    pub found: Rgb,
    pub current: Rgb,
    pub ansi: [Rgb; 16],
}

const DARK: [&str; 22] = [
    "#e4e4de", "#1f1f1f", "#f3f3ef", "#181817", "#3c3c39", "#f3f3ef", "#2c2c29", "#e58c84",
    "#7aba7c", "#bda750", "#73aceb", "#cf8ec9", "#39bcc3", "#c9c9c3", "#7a7a72", "#fba8a0",
    "#98d299", "#d4c174", "#92c5ff", "#e6aae0", "#68d5da", "#f3f3ef",
];
const LIGHT: [&str; 22] = [
    "#2a2a27", "#fbfbf9", "#1b1b19", "#ffffff", "#dcdcd6", "#1b1b19", "#2a2a27", "#aa4844",
    "#317f38", "#7f6a00", "#296eb4", "#944c8f", "#007b80", "#c2c2bb", "#75756e", "#9a3130",
    "#106e20", "#6b5a00", "#015ba6", "#84377f", "#00686c", "#e4e4de",
];
const NAMES: [&str; 6] = [
    "foreground",
    "background",
    "cursor",
    "cursorText",
    "selectionBackground",
    "selectionForeground",
];

impl Colors {
    /// The colours that follow the wallpaper, with Luft's own for what is missing from them.
    pub fn new(dark: bool, wallpaper: &HashMap<String, String>) -> Self {
        let own = if dark { &DARK } else { &LIGHT };
        let color = |index: usize| {
            let name = match NAMES.get(index) {
                Some(name) => (*name).to_owned(),
                None => format!("color{}", index - NAMES.len()),
            };
            wallpaper
                .get(&name)
                .and_then(|hex| Shade::parse(hex).ok())
                .or_else(|| Shade::parse(own[index]).ok())
                .map(rgb)
                .expect("Luft's own colours are colours")
        };
        let (background, yellow) = (color(1), color(NAMES.len() + 3));
        Self {
            dark,
            foreground: color(0),
            background,
            cursor: color(2),
            cursor_text: color(3),
            selection: color(4),
            selected_text: color(5),
            found: mix(background, yellow, 0.28),
            current: mix(background, yellow, 0.62),
            ansi: std::array::from_fn(|index| color(NAMES.len() + index)),
        }
    }
}

pub fn rgb(Shade { r, g, b }: Shade) -> Rgb {
    [r, g, b]
}

pub fn color([r, g, b]: Rgb) -> Shade {
    Shade { r, g, b }
}

pub fn index(index: usize) -> PaletteIndex {
    PaletteIndex(index as u8)
}

pub fn mix(from: Rgb, to: Rgb, share: f32) -> Rgb {
    std::array::from_fn(|part| {
        let (from, to) = (f32::from(from[part]), f32::from(to[part]));
        (from + (to - from) * share).round() as u8
    })
}

/// Text on a light background is made darker until it can be read there.
const LEAST_CONTRAST: f64 = 3.0;

#[derive(Default)]
pub struct Contrast(HashMap<(Rgb, Rgb), Rgb>);

impl Contrast {
    pub fn readable(&mut self, text: Rgb, background: Rgb) -> Rgb {
        if self.0.len() > 4096 {
            self.0.clear();
        }
        *self
            .0
            .entry((text, background))
            .or_insert_with(|| darkened(text, background))
    }
}

fn darkened(text: Rgb, background: Rgb) -> Rgb {
    let behind = color(background);
    let towards = if behind.luminance() > 0.18 {
        [0; 3]
    } else {
        [255; 3]
    };
    (0..=10)
        .map(|step| mix(text, towards, step as f32 / 10.0))
        .find(|&mixed| color(mixed).contrast(behind) >= LEAST_CONTRAST)
        .unwrap_or(towards)
}
