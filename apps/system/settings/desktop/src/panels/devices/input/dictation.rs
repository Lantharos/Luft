use luft_app::launch;
use luft_i18n::t;
pub use luft_speech::client;
use serde::Deserialize;

use crate::L10N;

#[derive(Deserialize)]
pub struct Homepage {
    url: String,
    token: Option<String>,
}

pub fn open_homepage(Homepage { url, token }: Homepage) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err(t!(L10N, "desktop-dictation-not-web-address"));
    }
    launch::open(&url, token.as_deref()).map_err(|error| error.to_string())
}
