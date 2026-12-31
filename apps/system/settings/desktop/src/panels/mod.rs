mod connections;
mod devices;
mod personalization;
mod policy;
pub mod protection;
mod system;

pub use connections::{bluetooth, post, traffic};
pub use devices::sound as effects;
pub use devices::{
    display::brightness,
    hardware,
    input::{dictation, layouts, methods, shortcuts},
    pen, power, printers,
    sound::{Direction as SoundDirection, Meters},
};
pub use personalization::appearance::themes::native as themes;
pub use personalization::appearance::wallpaper::choose as lock_picture;
pub use personalization::appearance::{cursors, fonts, wallpaper};
pub use policy::{Confinement, confinement};
pub use protection::security;
pub use system::accounts::{
    login, online,
    users::{choose_picture, password, rename_user, sign_in, users},
};
pub use system::apps::permissions as app_permissions;
pub use system::apps::sounds as app_sounds;
pub use system::erase;
pub use system::updates::{
    CHECK_GRAPHICS_ARGUMENT, Checked as UpdateCheck, Found as UpdateOffer, check_graphics,
};
pub use system::{about, language::datetime};
