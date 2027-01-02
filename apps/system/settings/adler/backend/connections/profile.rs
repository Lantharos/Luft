use adler::{Builder, command, commands};
use luft_network::certificate::{self, Purpose};
use luft_network::profile::{self, Profile, Save};

use super::super::outside;

/// How a saved connection connects.
#[command]
async fn read_profile(connection: String) -> Result<Profile, String> {
    profile::load(&connection).await
}

/// The password of a saved connection, when it has one.
#[command]
async fn read_profile_secret(connection: String) -> Result<Option<String>, String> {
    profile::secret(&connection).await
}

#[command]
async fn save_profile(save: Save) -> Result<(), String> {
    profile::save(save).await
}

/// Lets the person pick a certificate or key, and gives its path.
#[command]
async fn choose_certificate(purpose: Purpose) -> Result<Option<String>, String> {
    certificate::choose(purpose).await
}

pub fn profile(app: Builder) -> Builder {
    app.commands(outside(commands![
        read_profile,
        read_profile_secret,
        save_profile,
        choose_certificate,
    ]))
}
