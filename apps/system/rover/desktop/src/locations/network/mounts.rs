use gio::prelude::*;
use luft_i18n::t;

use crate::l10n::L10N;

const APPLE_SCHEME: &str = "afc";

pub fn explain(folder: &gio::File, error: &gio::glib::Error) -> String {
    let refused = error.matches(gio::IOErrorEnum::ConnectionRefused)
        || error.matches(gio::IOErrorEnum::PermissionDenied);
    if refused && folder.has_uri_scheme(APPLE_SCHEME) {
        return t!(L10N, "rover-network-untrusted");
    }
    error.message().to_owned()
}
