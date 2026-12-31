pub mod homes;
pub mod hsi;
pub mod recovery;
pub mod trust;
pub mod usb;

use serde::Deserialize;

use luft_app::dbus::service as properties;

#[derive(Deserialize)]
pub struct RecoveryKey {
    key: String,
}
