mod drive;
mod grow;
mod meet;
mod top_level;
mod working;

use std::path::Path;

use anyhow::Result;
use luft_storage::btrfs::Volume;

use crate::system::host::notify;

pub use grow::grow;
pub(crate) use top_level::TopLevel;
pub use working::claim;
pub(crate) use working::wait_claim;

pub fn continue_at_start() -> Result<()> {
    if let Err(error) = notify::ready() {
        eprintln!("Luft couldn't let people sign in yet: {error:#}");
    }
    let cleared = meet::clear_up();
    if let Err(error) = Volume::at(Path::new("/var")).and_then(|volume| volume.tidy()) {
        eprintln!("Couldn't have Btrfs tidy up Luft's file system: {error:#}");
    }
    cleared
}
