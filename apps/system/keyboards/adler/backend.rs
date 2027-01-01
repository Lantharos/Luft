use luft_i18n::{Localizer, localizer};

use crate::Sender;

pub static KEYBOARDS: Localizer = localizer!("../system/keyboards/locales", ["keyboards"]);

pub fn start(_out: Sender, _arguments: Vec<String>) -> impl FnMut(&str, &str) {
    |_, _| {}
}
