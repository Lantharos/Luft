use luft_app::launch;
use luft_i18n::t;
pub use luft_speech::client;
pub use luft_speech::types::Overview;

use crate::L10N;

pub fn open_homepage(url: &str, token: Option<&str>) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err(t!(L10N, "desktop-dictation-not-web-address"));
    }
    launch::open(url, token).map_err(|error| error.to_string())
}
