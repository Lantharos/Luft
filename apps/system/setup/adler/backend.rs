use luft_i18n::{Localizer, localizer};

use crate::Sender;

pub static SETUP: Localizer = localizer!("../system/setup/locales", ["setup"]);

pub fn start(out: Sender, arguments: Vec<String>) -> impl FnMut(&str, &str) {
    out.send("setup.launch", &arguments);
    |_: &str, _: &str| {}
}
