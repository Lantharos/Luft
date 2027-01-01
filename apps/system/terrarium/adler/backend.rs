use luft_i18n::{Localizer, localizer};

use crate::Sender;

pub static TERRARIUM: Localizer = localizer!("../system/terrarium/locales", ["terrarium"]);

pub fn start(_out: Sender, _arguments: Vec<String>) -> impl FnMut(&str, &str) {
    |_: &str, _: &str| {}
}
