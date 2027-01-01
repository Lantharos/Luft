pub mod partition;
pub mod transfer;
pub mod used;

use std::fs::File;
use std::os::fd::OwnedFd;

use luft_app::dbus::objects::Objects;

use crate::actions::mounting;
use crate::udisks::{self, BLOCK, no_options};

/// Opens a drive or a partition to read all of it, with nothing else using it.
/// Comes with what has to be mounted again afterwards.
pub async fn open_for_backup(
    objects: &Objects,
    block: &str,
) -> Result<(Vec<String>, File), String> {
    let mounted = mounting::release_all(objects, block).await?;
    match udisks::call::<zbus::OwnedFd>(block, BLOCK, "OpenForBackup", &(no_options(),)).await {
        Ok(source) => Ok((mounted, File::from(OwnedFd::from(source)))),
        Err(error) => {
            mounting::mount_again(&mounted).await;
            Err(error)
        }
    }
}
