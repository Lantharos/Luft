use gio::prelude::*;
use luft_i18n::t;

use crate::l10n::L10N;

const APPLE_SCHEME: &str = "afc";

pub fn explain_connect(uri: &str, error: &gio::glib::Error) -> String {
    let refused = error.matches(gio::IOErrorEnum::ConnectionRefused)
        || error.matches(gio::IOErrorEnum::PermissionDenied);
    if refused && gio::File::for_uri(uri).uri_scheme().as_deref() == Some(APPLE_SCHEME) {
        return t!(L10N, "rover-network-untrusted");
    }
    explain(error)
}

pub fn explain(error: &gio::glib::Error) -> String {
    if error.matches(gio::IOErrorEnum::FailedHandled) {
        return "cancelled".to_owned();
    }
    error.message().to_owned()
}
