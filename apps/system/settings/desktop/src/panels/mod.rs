mod connections;
mod devices;
mod personalization;
mod policy;
pub mod protection;
mod system;

use luft_app::Events;
use sabine::SabineWindow;

pub use connections::{bluetooth, post, traffic};
pub use devices::sound as effects;
pub use devices::{
    display::brightness,
    hardware,
    input::{dictation, layouts, methods, shortcuts},
    pen, power, printers,
    sound::{Direction as SoundDirection, Meters},
};
pub use personalization::appearance::wallpaper::choose as lock_picture;
pub use personalization::appearance::{cursors, fonts, wallpaper};
pub use personalization::{appearance::themes::native as themes, extensions};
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

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    let window = policy::register(window, events);
    let window = devices::hardware::register(window, events);
    let window = connections::network::register(window, events);
    let window = connections::bluetooth::register(window, events);
    let window = connections::post::register(window);
    let window = connections::traffic::register(window);
    let window = devices::display::register(window, events);
    let window = devices::sound::register(window, events);
    let window = devices::power::register(window, events);
    let window = devices::input::register(window, events);
    let window = devices::pen::register(window);
    let window = devices::printers::register(window, events);
    let window = personalization::appearance::register(window, events);
    let window = personalization::accessibility::register(window);
    let window = personalization::extensions::register(window, events);
    let window = system::apps::register(window, events);
    let window = protection::privacy::register(window);
    let window = protection::crash_reports::register(window);
    let window = protection::sharing::register(window, events);
    let window = protection::developer::register(window);
    let window = protection::security::register(window, events);
    let window = protection::keyring::register(window, events);
    let window = protection::remote_login::register(window, events);
    let window = system::accounts::register(window, events);
    let window = system::language::register(window, events);
    let window = system::updates::register(window, events);
    let window = system::erase::register(window);
    let window = luft_joining::register(window, events);
    system::about::register(window, events)
}
