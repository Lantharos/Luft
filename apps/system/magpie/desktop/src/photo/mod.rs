mod decode;
mod drawing;
mod metadata;
mod wallpaper;

pub use decode::{Animation, Opened, Pixels, Playing, as_png, open};
pub use drawing::Drawing;
pub use metadata::{Facts, ImageDetails, details, facts};
pub use wallpaper::{WallpaperStyle, set_wallpaper};
