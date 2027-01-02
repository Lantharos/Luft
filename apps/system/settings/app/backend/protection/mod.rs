pub mod encryption;
pub mod keyring;
pub mod privacy;
pub mod remote;
pub mod sharing;

use adler::Builder;

pub fn protection(app: Builder) -> Builder {
    app.plugin(encryption::encryption)
        .plugin(privacy::privacy)
        .plugin(keyring::keyring)
        .plugin(remote::remote)
        .plugin(sharing::sharing)
}
