pub mod fonts;
mod glass;
mod lock;
pub mod themes;
pub mod wallpaper;

use adler::Builder;

pub fn personalization(app: Builder) -> Builder {
    app.plugin(fonts::fonts)
        .plugin(themes::themes)
        .plugin(wallpaper::wallpaper)
        .plugin(lock::lock)
}
