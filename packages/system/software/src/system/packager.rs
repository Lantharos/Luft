use luft_dbus::service::Service;
use luft_i18n::t;

use crate::l10n::L10N;

const PACKAGES: Service = Service {
    name: "com.lantharos.Packages1",
    path: "/com/lantharos/Packages1",
    interface: "com.lantharos.Packages1",
};

/// The service that changes system packages and extensions, or why this computer can't have any.
/// It only runs where the encrypted volume it keeps them on is.
pub fn packager() -> Result<&'static Service, String> {
    if luft_storage::encrypted_homes() {
        Ok(&PACKAGES)
    } else {
        Err(t!(L10N, "software-needs-encrypted-volume"))
    }
}
