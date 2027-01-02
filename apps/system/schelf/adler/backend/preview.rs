use std::sync::LazyLock;

use adler::Topic;
use luft_software::http::missing;

/// Whether this Schelf only shows things, as it does where settings are kept in memory.
pub static PREVIEW: Topic<bool> = Topic::new("preview").from_setup();

static MEMORY: LazyLock<bool> =
    LazyLock::new(|| std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory"));

pub fn on() -> bool {
    *MEMORY
}

/// Stops what would change something when this Schelf only shows things.
pub fn refuse() -> Result<(), String> {
    if on() { Err(missing()) } else { Ok(()) }
}
