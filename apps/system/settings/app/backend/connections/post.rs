use adler::{Builder, command, commands};
use settings_lib::post;

use super::super::outside;

/// What others nearby know this computer as.
#[command]
async fn read_post_name() -> Result<String, String> {
    post::name().await
}

/// Shows up for a device to pair with, and gives the code it asks for.
#[command]
async fn start_post_pairing() -> Result<String, String> {
    post::start_pairing().await
}

#[command]
async fn stop_post_pairing() -> Result<(), String> {
    post::stop_pairing().await
}

pub fn post(app: Builder) -> Builder {
    app.commands(outside(commands![
        read_post_name,
        start_post_pairing,
        stop_post_pairing,
    ]))
}
