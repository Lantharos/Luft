pub mod gsettings;
mod panels;
mod parse;

use luft_i18n::{Localizer, localizer};

pub use luft_calendar::{client as calendars, types::CalendarChange};
pub use luft_joining as joining;
pub use panels::{
    CHECK_GRAPHICS_ARGUMENT, Confinement, app_sounds, check_graphics, confinement, effects, erase,
};
pub use panels::{
    Meters, SoundDirection, UpdateCheck, UpdateOffer, about, brightness, datetime, hardware, pen,
    power, protection, security, users,
};
pub use panels::{
    app_permissions, choose_picture, lock_picture, login, password, post, rename_user, themes,
    traffic,
};
pub use panels::{bluetooth, dictation, layouts, methods, online, printers, shortcuts, sign_in};

pub use panels::{cursors, fonts, wallpaper};

pub static L10N: Localizer = localizer!("locales", ["desktop"]);
