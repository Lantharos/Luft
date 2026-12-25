mod error;
mod interface;
mod prompt;

use luft_files::client::{NAME, PATH};

use interface::Files;

pub fn run() -> zbus::Result<()> {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(luft_dbus::idle::serve(NAME, PATH, Files::new))
}
