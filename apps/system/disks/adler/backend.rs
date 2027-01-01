use luft_app::Activation;
use luft_i18n::{Localizer, localizer};

use crate::Sender;

pub static DISKS: Localizer = localizer!(
    "../system/disks/locales",
    ["disks", "editor", "space", "systems"]
);

pub fn arguments() -> Vec<String> {
    Activation::current_process().arguments().to_vec()
}

pub fn activate(_: &Sender, _: Vec<String>) {}

pub fn start(out: Sender, arguments: Vec<String>) -> impl FnMut(&str, &str) {
    activate(&out, arguments);
    |_, _| {}
}
